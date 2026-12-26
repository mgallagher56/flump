import { usesUkRules } from "@flump/api-contract";
import { EMAIL_CHANGE } from "@flump/copy/emailChange";
import { formatPlans, PAY_DETAILS, STUDENT_LOAN_NOT_SET } from "@flump/copy/pay";
import { PROFILE, PROFILE_PICTURE, SAVE, SECURITY } from "@flump/copy/settings";
import { Camera, Landmark, Trash2, UserRound } from "@flump/icons/web";
import {
  Button,
  ButtonLink,
  Card,
  controlProps,
  FormField,
  Icon,
  PageSection,
  Select,
  TextInput,
  useOptionalToast,
} from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import { useRef, useState } from "react";
import type { ChangeEvent, FC, MouseEvent } from "react";
import UserAvatar from "~/components/navigation/UserAvatar";
import {
  accountEmail,
  accountLabel,
  fieldGrid,
  sectionCard,
  sharedHeadingRows,
  statusText,
} from "~/components/structure/sectionLayout.styles";
import { AgeAndPaySection } from "~/features/settings/components/AgeAndPaySection/AgeAndPaySection";
import { EmailChangeDialog } from "~/features/settings/components/EmailChangeDialog/EmailChangeDialog";
import { SecuritySection } from "~/features/settings/components/SecuritySection/SecuritySection";
import { useNavigateOrLoad } from "~/hooks/useNavigateOrLoad";
import { useUserProfile } from "~/hooks/useUserProfile";
import type { TaxRegion, UserProfile, UserProfileUpdate } from "~/hooks/useUserProfile";
import { processImageFile } from "~/utils/avatar";
import { STUDENT_LOAN_OPTIONS, TAX_REGION_OPTIONS } from "../../profileOptions";
import {
  avatarActions,
  avatarHelp,
  avatarRow,
  avatarText,
  avatarTitle,
  changeEmail,
  linkRow,
  profileGrid,
} from "./ProfileSections.styles";

const MULTIPLE_PLANS = "MULTIPLE";

/**
 * Where the rest of the profile is edited: text links, not buttons (E16 PR 9). The pension page
 * link sits in the age and pay section, beside the rates.
 */
const ELSEWHERE_LINKS = [
  { href: "/app/take-home", label: "Tax and take-home pay", id: "settings-link-tax" },
  { href: "/app/mortgage", label: "Your mortgage", id: "settings-link-mortgage" },
] as const;
/** The fields the details and tax cards edit. Age and pay save in their own section. */
interface ProfileFormState {
  firstName: string | null;
  lastName: string | null;
  taxRegion: TaxRegion | null;
  studentLoanPlans: Array<string> | null;
}

type SaveArea = "details" | "tax";

export const PROFILE_SAVED_MESSAGE = SAVE.saved;
export const PROFILE_SAVE_FAILED = SAVE.failed;

export interface ProfileSectionsProps {
  /** The current profile (the loader copy until the shared atom is seeded). */
  profile: UserProfile;
  /** The email the person signs in with; null when it could not be read. */
  email?: string | null;
  /** The signed-in auth user, used for name and avatar fallbacks. */
  user?: { firstName?: string; lastName?: string; user_metadata?: Record<string, string> } | null;
}

/**
 * The Profile page's sections (R2-9): facts about you. Your details, Your age and pay, How we work
 * out your tax, Security. How the app behaves is in Settings. One save model. Every change saves straight away, as the net worth choices
 * already did: a name when the field is left, a list or switch when it changes, a picture when it
 * is chosen. Each save shows the saved value in place and a short "Saved" toast; a failed save puts
 * the saved value back and says so on the card, so the toast is never the only record.
 */
export const ProfileSections: FC<ProfileSectionsProps> = ({ profile, email, user }) => {
  const { updateProfile } = useUserProfile();
  const toast = useOptionalToast()?.toast;

  const [emailChange, setEmailChange] = useState({ open: false, key: 0 });
  const closeEmailChange = () => setEmailChange((n) => ({ ...n, open: false }));

  const navigate = useNavigateOrLoad();

  const initial: ProfileFormState = {
    firstName: profile.firstName ?? user?.firstName ?? user?.user_metadata?.first_name ?? null,
    lastName: profile.lastName ?? user?.lastName ?? user?.user_metadata?.last_name ?? null,
    taxRegion: profile.taxRegion ?? null,
    studentLoanPlans: profile.studentLoanPlans ?? null,
  };
  const [form, setForm] = useState<ProfileFormState>(initial);
  const savedForm = useRef<ProfileFormState>(initial);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatarUrl);
  const [errors, setErrors] = useState<Partial<Record<SaveArea, string>>>({});

  const setError = (area: SaveArea, message: string | null) =>
    setErrors((prev) => {
      const next = { ...prev };
      if (message) {
        next[area] = message;
      } else {
        delete next[area];
      }
      return next;
    });

  /**
   * Saves one change. The saved copy moves first, so a second save that starts before this one
   * ends (Enter then leaving the field, or two fields at once) builds on it and is not repeated.
   * On failure only this change's fields go back, and the card says why.
   */
  const saveFields = async (area: SaveArea, patch: Partial<ProfileFormState>) => {
    const keys = Object.keys(patch) as Array<keyof ProfileFormState>;
    const previous: Partial<ProfileFormState> = {};
    for (const key of keys) {
      (previous as Record<string, unknown>)[key] = savedForm.current[key];
    }
    savedForm.current = { ...savedForm.current, ...patch };
    setForm((p) => ({ ...p, ...patch }));
    setError(area, null);
    try {
      // Only the fields changed: the country (and the currency that follows it) is never resent.
      await updateProfile(patch as UserProfileUpdate);
      toast?.({ title: PROFILE_SAVED_MESSAGE, tone: "positive" });
    } catch {
      savedForm.current = { ...savedForm.current, ...previous };
      setForm((p) => ({ ...p, ...previous }));
      setError(area, PROFILE_SAVE_FAILED);
    }
  };

  /** A name saves when the field is left, and only if it changed. */
  const saveName = (key: "firstName" | "lastName") => {
    const value = form[key]?.trim() || null;
    if (value === savedForm.current[key]) {
      return;
    }
    void saveFields("details", { [key]: value });
  };

  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      return;
    }
    setUploadingImage(true);
    setError("details", null);
    let dataUrl: string;
    try {
      // The file checks run in the browser, so their messages are ours, never a server's.
      dataUrl = await processImageFile(file);
    } catch (error) {
      setError(
        "details",
        error instanceof Error && error.message ? error.message : PROFILE_PICTURE.unreadable,
      );
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }
    const previous = avatarUrl;
    try {
      setAvatarUrl(dataUrl);
      await updateProfile({ avatarUrl: dataUrl });
      toast?.({ title: PROFILE_SAVED_MESSAGE, tone: "positive" });
    } catch {
      // Show the picture that is still saved, not the one that failed.
      setAvatarUrl(previous);
      setError("details", PROFILE_PICTURE.saveFailed);
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveImage = async () => {
    setUploadingImage(true);
    setError("details", null);
    const previous = avatarUrl;
    try {
      setAvatarUrl(null);
      await updateProfile({ avatarUrl: null });
      toast?.({ title: PROFILE_PICTURE.deleted, tone: "positive" });
    } catch {
      // The picture is still saved, so keep showing it.
      setAvatarUrl(previous);
      setError("details", PROFILE_PICTURE.deleteFailed);
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const errorLine = (area: SaveArea) =>
    errors[area] ? (
      <p
        className={statusText({ tone: "danger" })}
        data-testid={`profile-${area}-error`}
        id={`profile-${area}-error`}
        role="alert"
      >
        {errors[area]}
      </p>
    ) : null;

  const ownsHome = profile.housingStatus === "mortgage" || profile.housingStatus === "own_outright";

  const avatarProfile = {
    ...profile,
    firstName: form.firstName,
    lastName: form.lastName,
    avatarUrl,
  };

  return (
    <div
      className={cx(sharedHeadingRows(), profileGrid())}
      id="profile-sections"
      data-testid="profile-sections"
    >
      <PageSection
        description="Your name, picture and the email you sign in with."
        headingId="your-details-heading"
        icon={UserRound}
        id="settings-your-details"
        title={PROFILE.detailsTitle}
        tone="neutral"
      >
        <Card grain="standard" className={sectionCard()}>
          <div className={avatarRow()}>
            <UserAvatar bordered profile={avatarProfile} size={72} user={user} />
            <div className={avatarText()}>
              <p className={avatarTitle()}>{PROFILE_PICTURE.title}</p>
              <p className={avatarHelp()}>
                {avatarUrl ? PROFILE_PICTURE.shown : PROFILE_PICTURE.initials}
              </p>
              <div className={avatarActions()}>
                <input
                  ref={fileInputRef}
                  hidden
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  aria-label="Upload profile picture"
                  data-testid="profile-picture-input"
                  id="profile-picture-input"
                  type="file"
                  onChange={(e) => void handleImageUpload(e)}
                />
                <Button
                  data-testid="upload-picture-button"
                  disabled={uploadingImage}
                  id="upload-picture-button"
                  size="sm"
                  type="button"
                  variant="secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Icon icon={Camera} size="sm" stamp="small" />
                  {uploadingImage
                    ? PROFILE_PICTURE.processing
                    : avatarUrl
                      ? PROFILE_PICTURE.change
                      : PROFILE_PICTURE.upload}
                </Button>
                {avatarUrl ? (
                  <Button
                    data-testid="remove-picture-button"
                    disabled={uploadingImage}
                    id="remove-picture-button"
                    size="sm"
                    type="button"
                    variant="dangerSubtle"
                    onClick={() => void handleRemoveImage()}
                  >
                    <Icon icon={Trash2} size="sm" stamp="small" />
                    {PROFILE_PICTURE.delete}
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          <div className={fieldGrid()}>
            <FormField id="first-name-input" label={PROFILE.firstName}>
              {(field) => (
                <TextInput
                  {...controlProps(field)}
                  data-testid="first-name-input"
                  autoComplete="given-name"
                  value={form.firstName ?? ""}
                  onBlur={() => saveName("firstName")}
                  onChange={(e) => setForm((p) => ({ ...p, firstName: e.target.value || null }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      saveName("firstName");
                    }
                  }}
                />
              )}
            </FormField>
            <FormField id="last-name-input" label={PROFILE.lastName}>
              {(field) => (
                <TextInput
                  {...controlProps(field)}
                  data-testid="last-name-input"
                  autoComplete="family-name"
                  value={form.lastName ?? ""}
                  onBlur={() => saveName("lastName")}
                  onChange={(e) => setForm((p) => ({ ...p, lastName: e.target.value || null }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      saveName("lastName");
                    }
                  }}
                />
              )}
            </FormField>
          </div>
          <div>
            <p className={accountLabel()}>{SECURITY.email}</p>
            <p className={accountEmail()} data-testid="profile-email" id="profile-email">
              {email || SECURITY.emailNotSet}
            </p>
            <Button
              className={changeEmail()}
              data-testid="change-email-button"
              id="change-email-button"
              size="sm"
              type="button"
              variant="secondary"
              onClick={() => setEmailChange((n) => ({ open: true, key: n.key + 1 }))}
            >
              {EMAIL_CHANGE.open}
            </Button>
            <EmailChangeDialog
              formKey={String(emailChange.key)}
              open={emailChange.open}
              onChanged={() => {
                closeEmailChange();
                toast?.({ title: EMAIL_CHANGE.done, tone: "positive" });
              }}
              onCancel={closeEmailChange}
            />
          </div>
          {errorLine("details")}
        </Card>
      </PageSection>

      {/* Keyed on the profile id, so the form seeds again once the saved profile arrives. */}
      <AgeAndPaySection key={profile.id} profile={profile} />

      {/* The UK tax questions. The answers saved are kept for a person who moves back. */}
      {usesUkRules(profile.country) ? (
        <PageSection
          description="Where you pay tax and your student loan plan change your take-home pay. Your salary and pension are in Your age and pay."
          headingId="tax-basis-heading"
          icon={Landmark}
          id="settings-tax-basis"
          title="How we work out your tax"
          tone="neutral"
        >
          <Card grain="standard" className={sectionCard()}>
            {/* E23 D06/D-4-C: region and student loan for users who onboarded before they were asked */}
            <div className={fieldGrid()}>
              <FormField id="tax-region-select" label={PAY_DETAILS.taxRegion}>
                {(field) => (
                  <Select
                    {...controlProps(field)}
                    data-testid="tax-region-select"
                    options={TAX_REGION_OPTIONS}
                    value={form.taxRegion ?? ""}
                    onChange={(e) =>
                      void saveFields("tax", {
                        taxRegion: (e.target.value || null) as TaxRegion | null,
                      })
                    }
                  />
                )}
              </FormField>
              <FormField id="student-loan-select" label={PAY_DETAILS.studentLoan}>
                {(field) => (
                  <Select
                    {...controlProps(field)}
                    data-testid="student-loan-select"
                    value={
                      form.studentLoanPlans == null
                        ? ""
                        : form.studentLoanPlans.length > 1
                          ? MULTIPLE_PLANS
                          : (form.studentLoanPlans[0] ?? "NONE")
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      // Several stored plans are kept as they are unless the user picks one.
                      if (v === MULTIPLE_PLANS) {
                        return;
                      }
                      void saveFields("tax", {
                        studentLoanPlans: v === "" ? null : v === "NONE" ? [] : [v],
                      });
                    }}
                  >
                    <option value="">{STUDENT_LOAN_NOT_SET}</option>
                    {(form.studentLoanPlans?.length ?? 0) > 1 && (
                      <option value={MULTIPLE_PLANS}>
                        {formatPlans(form.studentLoanPlans ?? [])}
                      </option>
                    )}
                    {STUDENT_LOAN_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
            </div>
            <div className={linkRow()}>
              {ELSEWHERE_LINKS.filter(
                // The mortgage page is for a home someone owns; a renter is not sent there.
                (link) => link.href !== "/app/mortgage" || ownsHome,
              ).map((link) => (
                <ButtonLink
                  data-testid={link.id}
                  href={link.href}
                  id={link.id}
                  key={link.href}
                  size="sm"
                  variant="link"
                  onClick={(e: MouseEvent<HTMLAnchorElement>) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) {
                      return;
                    }
                    e.preventDefault();
                    navigate(link.href);
                  }}
                >
                  {link.label}
                </ButtonLink>
              ))}
            </div>
            {errorLine("tax")}
          </Card>
        </PageSection>
      ) : null}

      <SecuritySection />
    </div>
  );
};
