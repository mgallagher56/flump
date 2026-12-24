import { MAX_BUDGET_CATEGORY_NAME_LENGTH, MAX_CUSTOM_BUDGET_CATEGORIES } from "@flump/api-contract";
import type {
  AddBudgetCategoryRequest,
  CreateBudgetEntryRequest,
  FeatureKey,
  UpdateBudgetEntryRequest,
} from "@flump/api-contract";
import { addBudgetMonths } from "@flump/finance-engine";
import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import type { EntityManager } from "typeorm";
import { withVersionClaim } from "../../contract/etag";
import { keysetPage } from "../../contract/pagination";
import type { KeysetOrder, Page, PageRequest } from "../../contract/pagination";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { featureDisabledException } from "../../features/feature-gate.interceptor";
import { FeatureStatesService } from "../../features/feature-states.service";
import { takeChangeOutOfPlanIn } from "../plans/plan-writes";
import {
  budgetReposOf,
  setsNewBudgetBill,
  createBudgetEntryWith,
  setsNewBudgetDates,
  staysOneOff,
  writeBudgetEntryUpdate,
} from "./budget-writes";
import type { BudgetWriteRepos } from "./budget-writes";

export { FULL_SHARE_MESSAGE, LINKED_LINE_SHARE_MESSAGE, ZERO_SHARE_MESSAGE } from "./budget-writes";

/** GET /budget-entries order: oldest first, id as tiebreak (keyset pagination, BE-09). */
const BUDGET_ORDER: KeysetOrder = {
  keys: [
    { column: '"b"."created_at"', kind: "timestamp" },
    { column: '"b"."id"', kind: "uuid" },
  ],
  direction: "ASC",
};

/** What the service uses of the profile repository: a transaction for the custom categories. */
type BudgetProfileRepo = Pick<Repository<UserProfile>, "manager">;

/** Budget entries and custom categories (BE-13, audit M19): the logic the controller used to hold. */
@Injectable()
export class BudgetService {
  constructor(
    @InjectRepository(BudgetEntry)
    private readonly budgetEntryRepository: Repository<BudgetEntry>,
    @InjectRepository(UserProfile)
    private readonly userProfileRepository: BudgetProfileRepo,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    @Inject(FeatureStatesService)
    private readonly features: Pick<FeatureStatesService, "isEnabled">,
  ) {}

  /** One keyset page of the user's entries; the entity's numeric transformer returns `amount` as a number. */
  /** One keyset page of the user's entries; `manager` runs it inside a caller's transaction. */
  async listEntries(
    userId: string,
    page: PageRequest,
    manager?: EntityManager,
  ): Promise<Page<BudgetEntry>> {
    const qb = (manager?.getRepository(BudgetEntry) ?? this.budgetEntryRepository)
      .createQueryBuilder("b")
      .where("b.userId = :userId", { userId });
    return keysetPage(qb, BUDGET_ORDER, page);
  }

  async addCustomCategory(
    userId: string,
    body: AddBudgetCategoryRequest,
  ): Promise<{ success: boolean; categories: Array<string> }> {
    const catName = body?.category?.trim();
    if (!catName) {
      throw new BadRequestException("Category name is required");
    }
    if (catName.length > MAX_BUDGET_CATEGORY_NAME_LENGTH) {
      throw new BadRequestException(
        `Category name may be at most ${MAX_BUDGET_CATEGORY_NAME_LENGTH} characters`,
      );
    }

    const normalized = catName.toLowerCase();
    // Read under the row's lock: a save writes the whole row back, so an unlocked read would undo
    // a change of country (or any other edit) that landed in between.
    return this.userProfileRepository.manager.transaction(async (em) => {
      const profiles = em.getRepository(UserProfile);
      const profile =
        (await profiles.findOne({ where: { userId }, lock: { mode: "for_no_key_update" } })) ??
        profiles.create({ userId });
      const categories = Array.isArray(profile.customBudgetCategories)
        ? profile.customBudgetCategories
        : [];
      if (categories.includes(normalized)) {
        return { success: true, categories };
      }
      // Audit L2: the list lives on the profile row, so it is capped. Re-adding an existing
      // category stays a no-op success even at the cap.
      if (categories.length >= MAX_CUSTOM_BUDGET_CATEGORIES) {
        throw new BadRequestException(
          `At most ${MAX_CUSTOM_BUDGET_CATEGORIES} custom budget categories are allowed`,
        );
      }
      profile.customBudgetCategories = [...categories, normalized];
      await profiles.save(profile);
      return { success: true, categories: profile.customBudgetCategories };
    });
  }

  async createEntry(userId: string, body: CreateBudgetEntryRequest): Promise<BudgetEntry> {
    if (!(await this.endsWhereNextLineStarts(userId, body))) {
      await this.assertMaySetMonths(userId, null, body);
    }
    return this.saveTakingChangeOutOfPlan(userId, body.fromPlan, (entries, repos) =>
      createBudgetEntryWith(repos(entries), userId, body),
    );
  }

  /** Conditional on `expected` when given (412 when stale, BE-09). */
  async updateEntry(
    userId: string,
    id: string,
    body: UpdateBudgetEntryRequest,
    expected: Date | undefined,
  ): Promise<BudgetEntry> {
    await this.assertMaySetMonths(userId, id, body);
    return this.saveTakingChangeOutOfPlan(userId, body.fromPlan, (entries, repos) =>
      withVersionClaim(
        entries,
        { id, user_id: userId },
        expected,
        () => new NotFoundException("Budget entry not found"),
        (repository) => writeBudgetEntryUpdate(repos(repository), userId, id, body),
      ),
    );
  }

  private async saveTakingChangeOutOfPlan(
    userId: string,
    fromPlan: CreateBudgetEntryRequest["fromPlan"],
    save: (
      entries: Repository<BudgetEntry>,
      repos: (entries: Repository<BudgetEntry>) => BudgetWriteRepos,
    ) => Promise<BudgetEntry>,
  ): Promise<BudgetEntry> {
    if (!fromPlan) {
      return save(this.budgetEntryRepository, (entries) => this.repos(entries));
    }
    if (!(await this.features.isEnabled("plans", userId))) {
      throw featureDisabledException();
    }
    return this.budgetEntryRepository.manager.transaction(async (em) => {
      await takeChangeOutOfPlanIn(em, userId, fromPlan);
      return save(em.getRepository(BudgetEntry), (entries) => budgetReposOf(entries.manager));
    });
  }

  /**
   * Setting a line's dates needs the `budgetDates` area. Only a new date is gated: saved dates
   * always count, and sending them back or clearing them always works, so closing the area never
   * changes a figure or blocks an edit of something else.
   */
  private async assertMaySetMonths(
    userId: string,
    id: string | null,
    body: UpdateBudgetEntryRequest,
  ): Promise<void> {
    if (!setsNewBudgetBill(null, body) && !setsNewBudgetDates(null, body)) {
      return;
    }
    const saved =
      id === null ? null : await this.budgetEntryRepository.findOne({ where: { id, userId } });
    const newDates = setsNewBudgetDates(saved, body);
    const datesOfOneOff = newDates && staysOneOff(saved, body);
    const needed: Array<FeatureKey> = [
      ...(setsNewBudgetBill(saved, body) || datesOfOneOff ? (["yearlyBills"] as const) : []),
      ...(newDates && !datesOfOneOff ? (["budgetDates"] as const) : []),
    ];
    for (const area of needed) {
      if (!(await this.features.isEnabled(area, userId))) {
        throw featureDisabledException();
      }
    }
  }

  /**
   * True for an add whose only date is the last month before a saved line of the same kind starts:
   * the take-home or rent line kept, or typed over, up to that month. The date is already in the
   * budget's figures, so it is not a new one: without it both lines would count from then on.
   */
  private async endsWhereNextLineStarts(
    userId: string,
    body: CreateBudgetEntryRequest,
  ): Promise<boolean> {
    if (!body.endMonth || body.startMonth || body.amountChanges?.length || body.oneOff) {
      return false;
    }
    const next = await this.budgetEntryRepository.findOne({
      where: {
        userId,
        startMonth: addBudgetMonths(body.endMonth, 1),
        oneOff: false,
        ...(body.isIncome ? { isIncome: true } : { isIncome: false, category: body.category }),
      },
    });
    return next !== null;
  }

  /** The repositories a write uses: `entries` is the route's own, or its transaction's. */
  private repos(entries: Repository<BudgetEntry>): BudgetWriteRepos {
    return { entries, accounts: this.accountRepository };
  }

  async deleteEntry(userId: string, id: string): Promise<{ success: boolean }> {
    const entry = await this.budgetEntryRepository.findOne({ where: { id, userId } });

    if (!entry) {
      throw new NotFoundException("Budget entry not found");
    }

    await this.budgetEntryRepository.remove(entry);
    return { success: true };
  }
}
