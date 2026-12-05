import { notFound } from "next/navigation";
import { AppError } from "../server";

/** Shows the 404 page for anything missing or belonging to another account. */
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof AppError && err.code === "not_found") notFound();
    throw err;
  }
}
