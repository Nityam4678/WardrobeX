import nodemailer from 'nodemailer'
import { env, smtpConfigured } from '../config/env.js'
import { AppError } from '../utils/AppError.js'

export async function sendPasswordResetEmail(
  email: string,
  token: string,
): Promise<void> {
  if (!smtpConfigured || !env.SMTP_HOST || !env.SMTP_FROM) {
    throw new AppError(503, 'Password reset email is not configured.')
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    ...(env.SMTP_USER && env.SMTP_PASSWORD
      ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } }
      : {}),
  })
  const resetUrl = new URL('/reset-password', env.CLIENT_ORIGIN)
  resetUrl.searchParams.set('token', token)

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to: email,
    subject: 'Reset your WardrobeX password',
    text: `Use this link to reset your WardrobeX password. It expires in 30 minutes: ${resetUrl.toString()}`,
  })
}
