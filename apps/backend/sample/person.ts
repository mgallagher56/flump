import { Entity } from "typeorm";
import { PersonColumns } from "../src/entities/person.columns";

@Entity("user_profiles")
export class Person extends PersonColumns {}
