import {
  Column,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  Relation,
} from "typeorm";
import { Book } from "./book.entity";

@Entity({ name: "categories" })
export class Category {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ name: "name", type: "varchar", length: 100, unique: true })
  name!: string;

  @Column({ name: "description", type: "text", nullable: true })
  description!: string | null;

  @OneToMany(() => Book, (book) => book.category)
  books!: Relation<Book[]>;
}
