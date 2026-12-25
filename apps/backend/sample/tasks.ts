import type { BaseRoute } from "@flump/api-contract";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { InjectRepository, TypeOrmModule } from "@nestjs/typeorm";
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from "typeorm";
import type { Repository } from "typeorm";
import { z } from "zod";
import { AuthGuard } from "../src/auth/auth.guard";
import type { AuthenticatedRequest } from "../src/auth/authenticated-request";

@Entity("sample_tasks")
export class Task {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id", type: "varchar" })
  userId: string;

  @Column({ type: "text" })
  title: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}

/** The table, as the product's first migration would make it. */
export const CREATE_TASKS_SQL = `
  CREATE TABLE "sample_tasks" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" character varying NOT NULL,
    "title" text NOT NULL,
    "created_at" timestamptz NOT NULL DEFAULT now()
  )`;

const TaskDto = z.strictObject({ id: z.uuid(), title: z.string() });
type TaskDto = z.infer<typeof TaskDto>;
/** One line: no control characters, which Postgres can refuse, and only valid Unicode. */
const Title = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[^\p{Cc}\p{Cs}]*$/u);
const AddTaskRequest = z.strictObject({ title: Title });
type AddTaskRequest = z.infer<typeof AddTaskRequest>;
const TaskParams = z.strictObject({ id: z.uuid() });

const ofUser = { auth: "user", ownership: "user", group: "tasks" } as const;

export const TASK_ROUTES: ReadonlyArray<BaseRoute> = [
  { ...ofUser, id: "tasks.list", method: "GET", path: "tasks", response: z.array(TaskDto) },
  {
    ...ofUser,
    id: "tasks.add",
    method: "POST",
    path: "tasks",
    status: 201,
    body: AddTaskRequest,
    response: TaskDto,
  },
  {
    ...ofUser,
    id: "tasks.remove",
    method: "DELETE",
    path: "tasks/:id",
    status: 204,
    params: TaskParams,
  },
];

const toDto = ({ id, title }: Task): TaskDto => ({ id, title });

@Injectable()
class TasksService {
  constructor(@InjectRepository(Task) private readonly tasks: Repository<Task>) {}

  async list(userId: string): Promise<Array<TaskDto>> {
    const rows = await this.tasks.find({ where: { userId }, order: { createdAt: "ASC" } });
    return rows.map(toDto);
  }

  async add(userId: string, title: string): Promise<TaskDto> {
    return toDto(await this.tasks.save(this.tasks.create({ userId, title })));
  }

  async remove(userId: string, id: string): Promise<void> {
    const { affected } = await this.tasks.delete({ id, userId });
    if (!affected) {
      throw new NotFoundException("Task not found");
    }
  }
}

@Controller("tasks")
@UseGuards(AuthGuard)
class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest): Promise<Array<TaskDto>> {
    return this.tasks.list(req.user.id);
  }

  @Post()
  @HttpCode(201)
  add(@Req() req: AuthenticatedRequest, @Body() body: AddTaskRequest): Promise<TaskDto> {
    return this.tasks.add(req.user.id, body.title);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(
    @Req() req: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.tasks.remove(req.user.id, id);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Task])],
  controllers: [TasksController],
  providers: [TasksService],
})
export class TasksModule {}
