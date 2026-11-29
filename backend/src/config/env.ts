import 'dotenv/config'
import { z } from 'zod'

const optionalValue = z.preprocess(
  (value: unknown) =>
    typeof value === 'string' && value.trim() === '' ? undefined : value,
  z.string().trim().min(1).optional(),
)

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
    MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/wardrobex'),
    JWT_ACCESS_SECRET: z
      .string()
      .min(32)
      .default('local-development-access-secret-change-before-deploy'),
    JWT_REFRESH_SECRET: z
      .string()
      .min(32)
      .default('local-development-refresh-secret-change-before-deploy'),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(600),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
    REFRESH_COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).default('strict'),
    SMTP_HOST: optionalValue,
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z.stringbool().default(false),
    SMTP_USER: optionalValue,
    SMTP_PASSWORD: optionalValue,
    SMTP_FROM: optionalValue,
    CLOUDINARY_CLOUD_NAME: optionalValue,
    CLOUDINARY_API_KEY: optionalValue,
    CLOUDINARY_API_SECRET: optionalValue,
    REMOVEBG_API_KEY: optionalValue,
    GEMINI_API_KEY: optionalValue,
    GEMINI_MODEL: z.string().trim().min(1).default('gemini-2.5-flash'),
    OPENWEATHERMAP_API_KEY: optionalValue,
    AMAZON_CREATORS_CLIENT_ID: optionalValue,
    AMAZON_CREATORS_CLIENT_SECRET: optionalValue,
    AMAZON_CREATORS_PARTNER_TAG: optionalValue,
    AMAZON_CREATORS_TOKEN_REGION: z.enum(['EU', 'NA', 'FE']).default('EU'),
  })
  .superRefine((value, context) => {
    if (
      value.NODE_ENV === 'production' &&
      (value.JWT_ACCESS_SECRET.startsWith('local-development-') ||
        value.JWT_REFRESH_SECRET.startsWith('local-development-') ||
        value.JWT_ACCESS_SECRET.includes('replace-with') ||
        value.JWT_REFRESH_SECRET.includes('use-a-different'))
    ) {
      context.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET'],
        message: 'Production must use unique, non-development JWT secrets.',
      })
    }

    if (value.JWT_ACCESS_SECRET === value.JWT_REFRESH_SECRET) {
      context.addIssue({
        code: 'custom',
        path: ['JWT_REFRESH_SECRET'],
        message: 'Access and refresh token secrets must be different.',
      })
    }

    if (
      (value.SMTP_USER && !value.SMTP_PASSWORD) ||
      (!value.SMTP_USER && value.SMTP_PASSWORD)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['SMTP_USER'],
        message: 'SMTP_USER and SMTP_PASSWORD must be configured together.',
      })
    }

    const smtpSettingsPresent = Boolean(
      value.SMTP_HOST || value.SMTP_FROM || value.SMTP_USER || value.SMTP_PASSWORD,
    )
    if (smtpSettingsPresent && (!value.SMTP_HOST || !value.SMTP_FROM)) {
      context.addIssue({
        code: 'custom',
        path: ['SMTP_HOST'],
        message: 'SMTP_HOST and SMTP_FROM must be configured together.',
      })
    }

    const cloudinarySettingsPresent = Boolean(
      value.CLOUDINARY_CLOUD_NAME ||
      value.CLOUDINARY_API_KEY ||
      value.CLOUDINARY_API_SECRET,
    )
    if (
      cloudinarySettingsPresent &&
      (!value.CLOUDINARY_CLOUD_NAME ||
        !value.CLOUDINARY_API_KEY ||
        !value.CLOUDINARY_API_SECRET)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['CLOUDINARY_CLOUD_NAME'],
        message:
          'CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET must be configured together.',
      })
    }

    const amazonCreatorsSettingsPresent = Boolean(
      value.AMAZON_CREATORS_CLIENT_ID ||
      value.AMAZON_CREATORS_CLIENT_SECRET ||
      value.AMAZON_CREATORS_PARTNER_TAG,
    )
    if (
      amazonCreatorsSettingsPresent &&
      (!value.AMAZON_CREATORS_CLIENT_ID ||
        !value.AMAZON_CREATORS_CLIENT_SECRET ||
        !value.AMAZON_CREATORS_PARTNER_TAG)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['AMAZON_CREATORS_CLIENT_ID'],
        message:
          'AMAZON_CREATORS_CLIENT_ID, AMAZON_CREATORS_CLIENT_SECRET, and AMAZON_CREATORS_PARTNER_TAG must be configured together.',
      })
    }

    if (value.REFRESH_COOKIE_SAME_SITE === 'none' && value.NODE_ENV !== 'production') {
      context.addIssue({
        code: 'custom',
        path: ['REFRESH_COOKIE_SAME_SITE'],
        message: 'SameSite=None requires production HTTPS cookies.',
      })
    }
  })

export const env = envSchema.parse(process.env)
export const smtpConfigured = Boolean(env.SMTP_HOST && env.SMTP_FROM)
export const cloudinaryConfigured = Boolean(
  env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
)
export const openWeatherConfigured = Boolean(env.OPENWEATHERMAP_API_KEY)
export const amazonCreatorsConfigured = Boolean(
  env.AMAZON_CREATORS_CLIENT_ID &&
  env.AMAZON_CREATORS_CLIENT_SECRET &&
  env.AMAZON_CREATORS_PARTNER_TAG,
)
