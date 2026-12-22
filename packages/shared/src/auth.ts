import { parsePhoneNumberFromString } from 'libphonenumber-js/min';
import { z } from 'zod';

export const CODE_LENGTH = 6;
export const PASSWORD_MIN_LENGTH = 10;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'That email address is too long.')
  .pipe(z.email('Enter an email address like name@example.com.'));

/** Accepts local Indian numbers or any number with a country code. Outputs E.164. */
export const phoneSchema = z
  .string()
  .trim()
  .max(32, 'That phone number is too long.')
  .transform((value, ctx) => {
    const parsed = parsePhoneNumberFromString(value, 'IN');
    if (!parsed?.isValid()) {
      ctx.addIssue({ code: 'custom', message: 'Enter a valid mobile number.' });
      return z.NEVER;
    }
    return parsed.number;
  });

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Use at least 3 characters.')
  .max(20, 'Use 20 characters or fewer.')
  .regex(/^[a-z0-9_]+$/, 'Use only letters, numbers and underscores.');

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, 'Enter your name.')
  .max(80, 'Use 80 characters or fewer.');

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters.`)
  .max(128, 'Use 128 characters or fewer.')
  .refine((value) => new Set(value).size >= 5, 'That password is too easy to guess.');

export const codeSchema = z
  .string()
  .trim()
  .regex(new RegExp(`^\\d{${CODE_LENGTH}}$`), `Enter the ${CODE_LENGTH}-digit code.`);

const profileFields = { fullName: fullNameSchema, username: usernameSchema };

export const signupEmailSchema = z
  .object({ ...profileFields, email: emailSchema, password: passwordSchema })
  .refine(({ email, password }) => password.toLowerCase() !== email, {
    path: ['password'],
    message: 'Your password can’t be your email address.',
  });

export const signupPhoneSchema = z.object({ ...profileFields, phone: phoneSchema });

export const loginEmailSchema = z.object({
  email: emailSchema,
  // Not passwordSchema: a login must not reveal or enforce the current password rules.
  password: z.string().min(1, 'Enter your password.').max(128, 'Use 128 characters or fewer.'),
});

export const loginPhoneSchema = z.object({ phone: phoneSchema });
export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resendCodeSchema = z.object({ challengeId: z.uuid() });
export const verifyCodeSchema = z.object({ challengeId: z.uuid(), code: codeSchema });
export const resetPasswordSchema = verifyCodeSchema.extend({ newPassword: passwordSchema });
export const refreshTokenSchema = z.object({ refreshToken: z.string().min(20).max(200) });

export const challengeSchema = z.object({
  challengeId: z.uuid(),
  expiresAt: z.iso.datetime(),
});

/** The signed-in person's own account. Contains private contact details: never use it for other people. */
export const ownAccountSchema = z.object({
  id: z.uuid(),
  fullName: z.string(),
  username: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  emailVerified: z.boolean(),
  phoneVerified: z.boolean(),
  createdAt: z.iso.datetime(),
});

export const sessionSchema = z.object({
  accessToken: z.string(),
  accessTokenExpiresAt: z.iso.datetime(),
  refreshToken: z.string(),
  user: ownAccountSchema,
});

export const authMethodsSchema = z.object({ email: z.boolean(), phone: z.boolean() });

export type SignupEmailInput = z.infer<typeof signupEmailSchema>;
export type SignupPhoneInput = z.infer<typeof signupPhoneSchema>;
export type LoginEmailInput = z.infer<typeof loginEmailSchema>;
export type LoginPhoneInput = z.infer<typeof loginPhoneSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResendCodeInput = z.infer<typeof resendCodeSchema>;
export type VerifyCodeInput = z.infer<typeof verifyCodeSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type Challenge = z.infer<typeof challengeSchema>;
export type OwnAccount = z.infer<typeof ownAccountSchema>;
export type Session = z.infer<typeof sessionSchema>;
export type AuthMethods = z.infer<typeof authMethodsSchema>;
