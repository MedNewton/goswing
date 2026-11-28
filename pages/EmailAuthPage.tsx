// pages/EmailAuthPage.tsx
import React, { useState, type ReactElement } from 'react';
import { View, Text, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import TextInput from '@/components/ui/AppTextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useSignIn, useSignUp } from '@clerk/clerk-expo';
import { useTranslation } from 'react-i18next';

type Props = Readonly<{
  onBack?: () => void;
  onSuccess?: () => void;   // existing user signed in
  onNewUser?: () => void;   // new user created → onboarding
  onForgotPassword?: (email?: string) => void;
}>;

type SignInStep = Readonly<{
  factor: 'first' | 'second';
  strategy: 'email_code' | 'phone_code' | 'totp';
  /** Masked email / phone Clerk sent the code to, if any. */
  destination: string | null;
}>;

/** Code factor to use, in order of preference: email, SMS, authenticator app. */
function pickCodeFactor(factors: ReadonlyArray<any> | null | undefined): any | null {
  const list = factors ?? [];
  return (
    list.find((f) => f?.strategy === 'email_code') ??
    list.find((f) => f?.strategy === 'phone_code') ??
    list.find((f) => f?.strategy === 'totp') ??
    null
  );
}

const cx = (...c: Array<string | false | null | undefined>) =>
  c.filter(Boolean).join(' ');

export default function EmailAuthPage({
  onBack,
  onSuccess,
  onNewUser,
  onForgotPassword,
}: Props): ReactElement {
  const { t } = useTranslation();
  const { signIn, setActive: setActiveFromSignIn, isLoaded: signInLoaded } = useSignIn();
  const { signUp, setActive: setActiveFromSignUp, isLoaded: signUpLoaded } = useSignUp();

  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  // Set when Clerk needs the new user to confirm their email with a code.
  const [verifyingEmail, setVerifyingEmail] = useState<string | null>(null);
  // Set when Clerk asks an existing user for a code at sign-in (new device
  // check or 2-step verification). Null during sign-up verification.
  const [signInStep, setSignInStep] = useState<SignInStep | null>(null);
  const [code, setCode] = useState<string>('');
  const [notice, setNotice] = useState<string | null>(null);

  const validate = (): string | null => {
    const e = email.trim();
    if (!e) return t('emailAuth.errEmailRequired');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return t('emailAuth.errEmailInvalid');
    if (!password || password.length < 6) return t('emailAuth.errPasswordShort');
    return null;
  };

  const handleContinue = async (): Promise<void> => {
    setError(null);
    const v = validate();
    if (v) {
      setError(v);
      return;
    }

    if (!signInLoaded || !signUpLoaded) {
      setError(t('emailAuth.errInitializing'));
      return;
    }

    setSubmitting(true);
    const identifier = email.trim().toLowerCase();

    try {
      // 1) Try SIGN-IN (existing user)
      try {
        const attempt = await signIn.create({
          identifier,
          password,
        });

        if (attempt.status === 'complete') {
          if (attempt.createdSessionId) {
            await setActiveFromSignIn({ session: attempt.createdSessionId });
          }
          onSuccess?.();
          return;
        }

        // Clerk asks for a code: a new-device check (email code) or the
        // user's 2-step verification (SMS or authenticator app).
        if (attempt.status === 'needs_second_factor' || attempt.status === 'needs_first_factor') {
          const second = attempt.status === 'needs_second_factor';
          const factor = pickCodeFactor(second ? attempt.supportedSecondFactors : attempt.supportedFirstFactors);
          if (factor) {
            if (factor.strategy === 'email_code') {
              const params = { strategy: 'email_code', emailAddressId: factor.emailAddressId } as any;
              await (second ? signIn.prepareSecondFactor(params) : signIn.prepareFirstFactor(params));
            } else if (factor.strategy === 'phone_code') {
              const params = { strategy: 'phone_code', phoneNumberId: factor.phoneNumberId } as any;
              await (second ? signIn.prepareSecondFactor(params) : signIn.prepareFirstFactor(params));
            }
            setCode('');
            setNotice(null);
            setSignInStep({ factor: second ? 'second' : 'first', strategy: factor.strategy, destination: factor.safeIdentifier ?? null });
            setVerifyingEmail(factor.safeIdentifier ?? identifier);
            return;
          }
        }

        console.warn('Unexpected sign-in status:', attempt.status, {
          firstFactors: attempt.supportedFirstFactors?.map((f: any) => f?.strategy),
          secondFactors: attempt.supportedSecondFactors?.map((f: any) => f?.strategy),
        });
        setError(t('emailAuth.errSignInGeneric'));
        return;
      } catch (err: any) {
        const firstCode: string | undefined = err?.errors?.[0]?.code;

        // "identifier not found" → treat as NEW USER → go to sign-up
        if (firstCode !== 'form_identifier_not_found') {
          if (firstCode === 'form_password_incorrect') {
            setError(t('emailAuth.errIncorrectPassword'));
          } else {
            setError(t('emailAuth.errSignInUnknown'));
          }
          console.warn('Clerk sign-in error:', JSON.stringify(err, null, 2));
          return;
        }
        // fallthrough to sign-up
      }

      // 2) SIGN-UP (new user)
      try {
        const signUpAttempt = await signUp.create({
          emailAddress: identifier,
          password,
        });

        if (signUpAttempt.status === 'complete' && signUpAttempt.createdSessionId) {
          await setActiveFromSignUp({ session: signUpAttempt.createdSessionId });
          onNewUser?.(); // AuthGate will mark onboarding pending and show Terms → Phone → Notifications
          return;
        }

        // Clerk requires the email to be confirmed before the account exists:
        // send a 6-digit code and show the code step.
        if (signUpAttempt.unverifiedFields?.includes('email_address')) {
          await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
          setCode('');
          setNotice(null);
          setVerifyingEmail(identifier);
          return;
        }

        console.warn('Unexpected sign-up status:', signUpAttempt.status, {
          missingFields: signUpAttempt.missingFields,
          unverifiedFields: signUpAttempt.unverifiedFields,
        });
        setError(t('emailAuth.errSignUpGeneric'));
      } catch (signUpErr: any) {
        console.warn('Clerk sign-up error:', JSON.stringify(signUpErr, null, 2));
        const firstCode: string | undefined = signUpErr?.errors?.[0]?.code;

        if (firstCode === 'form_password_pwned') {
          setError(t('emailAuth.errPasswordWeak'));
        } else if (firstCode === 'form_identifier_exists') {
          setError(t('emailAuth.errEmailExists'));
        } else {
          setError(t('emailAuth.errCouldNotCreate'));
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (): Promise<void> => {
    setError(null);
    setNotice(null);
    const value = code.replace(/\D/g, '');
    if (value.length !== 6) {
      setError(t('emailAuth.errCodeLength'));
      return;
    }
    if (!signUpLoaded) {
      setError(t('emailAuth.errInitializing'));
      return;
    }
    setSubmitting(true);
    if (signInStep) {
      try {
        const params = { strategy: signInStep.strategy, code: value } as any;
        const result = signInStep.factor === 'second' ? await signIn!.attemptSecondFactor(params) : await signIn!.attemptFirstFactor(params);
        if (result.status === 'complete' && result.createdSessionId) {
          await setActiveFromSignIn!({ session: result.createdSessionId });
          onSuccess?.();
          return;
        }
        console.warn('Unexpected status after sign-in code:', result.status);
        setError(t('emailAuth.errSignInGeneric'));
      } catch (err: any) {
        const firstCode: string | undefined = err?.errors?.[0]?.code;
        if (firstCode === 'form_code_incorrect') setError(t('emailAuth.errCodeIncorrect'));
        else if (firstCode === 'verification_expired') setError(t('emailAuth.errCodeExpired'));
        else if (firstCode === 'verification_failed' || firstCode === 'too_many_requests') setError(t('emailAuth.errCodeTooMany'));
        else {
          console.warn('Clerk sign-in code error:', JSON.stringify(err, null, 2));
          setError(t('emailAuth.errSignInGeneric'));
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }
    try {
      const result = await signUp.attemptEmailAddressVerification({ code: value });
      if (result.status === 'complete' && result.createdSessionId) {
        await setActiveFromSignUp({ session: result.createdSessionId });
        onNewUser?.();
        return;
      }
      console.warn('Unexpected status after email verification:', result.status, {
        missingFields: result.missingFields,
      });
      setError(t('emailAuth.errSignUpGeneric'));
    } catch (err: any) {
      const firstCode: string | undefined = err?.errors?.[0]?.code;
      if (firstCode === 'form_code_incorrect') setError(t('emailAuth.errCodeIncorrect'));
      else if (firstCode === 'verification_expired') setError(t('emailAuth.errCodeExpired'));
      else if (firstCode === 'verification_failed' || firstCode === 'too_many_requests') setError(t('emailAuth.errCodeTooMany'));
      else {
        console.warn('Clerk email verification error:', JSON.stringify(err, null, 2));
        setError(t('emailAuth.errSignUpGeneric'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async (): Promise<void> => {
    if (!signUpLoaded || !signInLoaded) return;
    setError(null);
    setNotice(null);
    try {
      if (signInStep) {
        if (signInStep.strategy === 'totp') return;
        const factors = signInStep.factor === 'second' ? signIn.supportedSecondFactors : signIn.supportedFirstFactors;
        const f = (factors ?? []).find((x: any) => x?.strategy === signInStep.strategy) as any;
        const params =
          signInStep.strategy === 'email_code'
            ? ({ strategy: 'email_code', emailAddressId: f?.emailAddressId } as any)
            : ({ strategy: 'phone_code', phoneNumberId: f?.phoneNumberId } as any);
        await (signInStep.factor === 'second' ? signIn.prepareSecondFactor(params) : signIn.prepareFirstFactor(params));
        setNotice(t('emailAuth.codeResent'));
        return;
      }
      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      setNotice(t('emailAuth.codeResent'));
    } catch (err: any) {
      console.warn('Clerk resend code error:', JSON.stringify(err, null, 2));
      setError(t('emailAuth.errCodeResend'));
    }
  };

  if (verifyingEmail) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-white">
        <KeyboardAvoidingView
          behavior={Platform.select({ ios: 'padding', android: undefined })}
          className="flex-1"
        >
          <View className="px-4 py-3 flex-row items-center justify-between">
            <Pressable
              onPress={() => {
                setVerifyingEmail(null);
                setSignInStep(null);
                setError(null);
                setNotice(null);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('emailAuth.useDifferentEmail')}
              className="h-10 w-10 items-center justify-center rounded-full active:opacity-80"
            >
              <Feather name="arrow-left" size={20} color="#0B1220" />
            </Pressable>
          </View>

          <View className="flex-1 px-5">
            <Text className="text-3xl text-black font-semibold text-center mt-6">
              {signInStep ? t('emailAuth.signInCodeTitle') : t('emailAuth.verifyTitle')}
            </Text>
            <Text className="text-base text-gray600 text-center mt-3">
              {signInStep
                ? signInStep.strategy === 'totp'
                  ? t('emailAuth.signInCodeTotp')
                  : signInStep.strategy === 'phone_code'
                    ? t('emailAuth.signInCodePhone', { phone: verifyingEmail })
                    : t('emailAuth.signInCodeEmail', { email: verifyingEmail })
                : t('emailAuth.verifyBody', { email: verifyingEmail })}
            </Text>

            <View className="mt-8">
              <TextInput
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                placeholderTextColor="#9CA3AF"
                accessibilityLabel={t('emailAuth.codeLabel')}
                className="w-full rounded-2xl bg-gray100 px-4 py-4 text-gray900 text-center text-2xl tracking-[8px]"
              />
            </View>

            {error ? (
              <View className="mt-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2">
                <Text className="text-red-600">{error}</Text>
              </View>
            ) : null}
            {notice ? (
              <View className="mt-3 rounded-xl bg-green-50 border border-green-200 px-3 py-2">
                <Text className="text-green-700">{notice}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={handleVerify}
              disabled={submitting}
              accessibilityRole="button"
              className={cx(
                'mt-6 rounded-2xl bg-black px-5 py-4 items-center justify-center',
                submitting && 'opacity-70'
              )}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="text-white text-base font-semibold">{t('emailAuth.verify')}</Text>
              )}
            </Pressable>

{signInStep?.strategy === 'totp' ? null : (
                        <Pressable onPress={handleResend} accessibilityRole="button" className="mt-5 items-center py-2">
              <Text className="text-base text-black font-medium">{t('emailAuth.resendCode')}</Text>
            </Pressable>
            )}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} className="flex-1 bg-white">
      <KeyboardAvoidingView
        behavior={Platform.select({ ios: 'padding', android: undefined })}
        className="flex-1"
      >
        <View className="px-4 py-3 flex-row items-center justify-between">
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            className="h-10 w-10 items-center justify-center rounded-full active:opacity-80"
          >
            <Feather name="arrow-left" size={20} color="#0B1220" />
          </Pressable>
        </View>

        <View className="flex-1 px-5">
          <Text className="text-3xl text-black font-semibold text-center mt-6">
            {t('emailAuth.title')}
          </Text>

          <View className="mt-8">
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              placeholder={t('emailAuth.email')}
              placeholderTextColor="#9CA3AF"
              className="w-full rounded-2xl bg-gray100 px-4 py-4 text-gray900"
            />
          </View>

          <View className="mt-4">
            <View className="flex-row items-center rounded-2xl bg-gray100 px-2">
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                placeholder={t('emailAuth.password')}
                placeholderTextColor="#9CA3AF"
                className="flex-1 px-2 py-4 text-gray900"
              />
              <Pressable
                accessibilityRole="button"
                className="h-10 w-10 items-center justify-center rounded-xl active:opacity-80"
                onPress={() => setShowPassword((v) => !v)}
              >
                <Feather name={showPassword ? 'eye-off' : 'eye'} size={18} color="#0B1220" />
              </Pressable>
            </View>
          </View>

          <View className="items-end mt-3">
            <Pressable onPress={() => onForgotPassword?.(email.trim())}>
              <Text className="text-base text-black">{t('emailAuth.forgot')}</Text>
            </Pressable>
          </View>

          {error ? (
            <View className="mt-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2">
              <Text className="text-red-600">{error}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={handleContinue}
            disabled={submitting}
            className={cx(
              'mt-6 rounded-2xl bg-black px-5 py-4 items-center justify-center',
              submitting && 'opacity-70'
            )}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-white text-base font-semibold">{t('emailAuth.continue')}</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
