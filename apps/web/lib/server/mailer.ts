import { AppError } from "./errors";

export interface Mailer {
  sendSignInLink(to: string, url: string, purpose: "signin" | "signup"): Promise<void>;
}

/** Local development: prints the link in the terminal running the dashboard. */
export const consoleMailer: Mailer = {
  async sendSignInLink(to, url, purpose) {
    console.log(
      `\n──── Sign-in email (MAIL_MODE=console) ────\nTo: ${to}\nPurpose: ${purpose}\nLink: ${url}\n───────────────────────────────────────────\n`,
    );
  },
};

/**
 * PLACEHOLDER: the production email provider and sending domain are not chosen
 * yet (the sending domain depends on the product domain). Until then only "console" works.
 */
const notConfigured: Mailer = {
  async sendSignInLink() {
    throw new AppError("unavailable", "Sign-in emails are not set up yet.");
  },
};

export function getMailer(vars: { MAIL_MODE?: string }): Mailer {
  return vars.MAIL_MODE === "console" ? consoleMailer : notConfigured;
}
