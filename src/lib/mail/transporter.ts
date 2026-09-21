import "server-only";

import nodemailer, { type Transporter } from "nodemailer";

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT ?? 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !port || !user || !pass) {
    throw new Error(
      "SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS in your environment."
    );
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465, // Gmail SMTP over SSL
    auth: { user, pass },
  });

  return transporter;
}

export async function sendLoginCode(email: string, code: string): Promise<void> {
  const from =
    process.env.SMTP_FROM ?? `Laundry <${process.env.SMTP_USER ?? ""}>`;

  await getTransporter().sendMail({
    from,
    to: email,
    subject: "رمز التحقق لتسجيل الدخول — Code de vérification",
    text: [
      "دار الغسيل — تسجيل الدخول",
      `رمز التحقق الخاص بك هو: ${code}`,
      "ينتهي صلاحيته خلال 5 دقائق.",
      "لا تشارك هذا الرمز مع أي شخص.",
      "",
      "La Maison du Lavage — Connexion",
      `Votre code de vérification est : ${code}`,
      "Il expire dans 5 minutes.",
      "Ne partagez jamais ce code.",
    ].join("\n"),
  });
}