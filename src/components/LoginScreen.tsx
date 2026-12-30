import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Clock, Heart, Search, Ticket, TrainFront } from 'lucide-react-native';
import { Logo } from './Logo';
import { Bob } from './Float3D';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEMO_OTP } from '../config';
import { colors, fontFor } from '../theme';
import { tr } from '../i18n';
import { Button, Txt } from './ui';

type Method = 'phone' | 'email';
const RESEND_SECONDS = 30;
const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

/** Password-free login: phone number + OTP, or Google email + verification code. */
export function LoginScreen({ title, hint, onSignIn }: { title: string; hint: string; onSignIn: (id: string, code: string) => Promise<boolean> }) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<'enter' | 'code'>('enter');
  const [method, setMethod] = useState<Method>('phone');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const digits = phone.replace(/\D/g, '');
  const target = method === 'phone' ? `+91 ${digits}` : email.trim();

  const sendCode = () => {
    if (method === 'phone' && digits.length !== 10) { setError(tr('Enter a 10-digit mobile number.')); return; }
    if (method === 'email' && !validEmail(email)) { setError(tr('Enter a valid Gmail address.')); return; }
    setError(''); setCode(''); setWait(RESEND_SECONDS); setStep('code');
  };
  const verify = async (value: string) => {
    if (value.length !== 6) { setError(tr('Enter the 6-digit code.')); return; }
    const ok = await onSignIn(target, value);
    if (!ok) { setError(tr('That code is not right. Check it and try again.')); setCode(''); }
  };
  const back = () => { setStep('enter'); setCode(''); setError(''); };
  const switchTo = (m: Method) => { setMethod(m); setError(''); };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.white }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 140 }}>
      <Txt w="bold" style={{ fontSize: 16 }}>{title}</Txt>
      {step === 'enter' ? <TravelHero /> : null}
      {step === 'enter' ? (
        <View style={{ marginTop: 8, gap: 12 }}>
          <Txt w="bold" style={{ fontSize: 20 }}>{method === 'phone' ? tr('Log in or sign up') : tr('Continue with Google')}</Txt>
          <Txt style={{ color: colors.sub, fontSize: 14 }}>{hint} {tr('No password needed.')}</Txt>
          {method === 'phone' ? (
            <>
              <View style={s.phoneRow}>
                <View style={s.cc}><Txt w="semi" style={{ fontSize: 16 }}>+91</Txt></View>
                <TextInput value={phone} onChangeText={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))} placeholder={tr('Mobile number')} placeholderTextColor="#333232"
                  keyboardType="number-pad" textContentType="telephoneNumber" autoComplete="tel" accessibilityLabel={tr('Mobile number')} onSubmitEditing={sendCode} style={[s.input, { flex: 1, fontFamily: fontFor('regular') }]} />
              </View>
              {error ? <Txt style={{ color: colors.warn }}>{error}</Txt> : null}
              <Button label={tr('Send OTP')} onPress={sendCode} />
              <View style={s.or}><View style={s.rule} /><Txt style={{ fontSize: 13, color: colors.sub }}>{tr('or')}</Txt><View style={s.rule} /></View>
              <Button label={tr('Continue with Google')} outline onPress={() => switchTo('email')} />
            </>
          ) : (
            <>
              <TextInput value={email} onChangeText={setEmail} placeholder={tr('Gmail address')} placeholderTextColor="#333232" keyboardType="email-address"
                autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" autoComplete="email" accessibilityLabel={tr('Gmail address')} onSubmitEditing={sendCode} style={[s.input, { fontFamily: fontFor('regular') }]} />
              {error ? <Txt style={{ color: colors.warn }}>{error}</Txt> : null}
              <Button label={tr('Send verification code')} onPress={sendCode} />
              <Pressable onPress={() => switchTo('phone')} accessibilityRole="button" style={s.link}><Txt w="semi" style={{ fontSize: 15, color: colors.primaryText }}>{tr('Use mobile number instead')}</Txt></Pressable>
            </>
          )}
          <Txt style={{ color: colors.sub, fontSize: 12 }}>{tr('Demo only: no code is really sent yet. Enter {code} on the next screen.', { code: DEMO_OTP })}</Txt>
        </View>
      ) : (
        <View style={{ marginTop: 32, gap: 12 }}>
          <Txt w="bold" style={{ fontSize: 20 }}>{method === 'phone' ? tr('Enter the OTP') : tr('Enter the verification code')}</Txt>
          <Txt style={{ color: colors.sub, fontSize: 14 }}>{method === 'phone' ? tr('We sent a 6-digit OTP by SMS to {target}.', { target }) : tr('We sent a 6-digit code to your Gmail at {target}.', { target })}</Txt>
          <TextInput autoFocus value={code} onChangeText={(v) => { const d = v.replace(/\D/g, '').slice(0, 6); setCode(d); setError(''); if (d.length === 6) verify(d); }}
            placeholder={tr('6-digit code')} placeholderTextColor="#333232" keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp"
            maxLength={6} accessibilityLabel={tr('6-digit code')} style={[s.input, { letterSpacing: 6, textAlign: 'center', fontSize: 20, fontFamily: fontFor('regular') }]} />
          {error ? <Txt style={{ color: colors.warn }}>{error}</Txt> : null}
          <Button label={tr('Verify and log in')} onPress={() => verify(code)} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Pressable onPress={back} accessibilityRole="button" style={s.link}><Txt w="semi" style={{ fontSize: 15, color: colors.primaryText }}>{method === 'phone' ? tr('Change number') : tr('Change email')}</Txt></Pressable>
            <Pressable onPress={() => { if (wait === 0) { setWait(RESEND_SECONDS); setCode(''); setError(''); } }} disabled={wait > 0} accessibilityRole="button" style={s.link}>
              <Txt w="semi" style={{ fontSize: 15, color: wait > 0 ? colors.sub : colors.primary }}>{wait > 0 ? tr('Resend in {n}s', { n: wait }) : tr('Resend code')}</Txt>
            </Pressable>
          </View>
          <Txt style={{ color: colors.sub, fontSize: 12 }}>{tr('Demo only: enter {code}.', { code: DEMO_OTP })}</Txt>
        </View>
      )}
    </ScrollView>
  );
}

const Chip = ({ icon, text, style, delay }: { icon: React.ReactNode; text: string; style: object; delay: number }) => (
  <Bob delay={delay} ms={1900 + delay} dy={7} style={[{ position: 'absolute' }, style]}>
    <View style={s.chip}>{icon}<Txt w="semi" style={{ fontSize: 13 }}>{text}</Txt></View>
  </Bob>
);
/** Shows what the app does before asking for a login: a traveller's mark with real facts floating around it, then three steps. */
function TravelHero() {
  return (
    <View style={{ marginTop: 16 }}>
      <View style={s.stage}>
        <View style={s.glowBig} /><View style={s.glowSmall} />
        <Bob ms={2600} dy={10}><View style={s.badge}><Logo size={88} color={colors.primary} /></View></Bob>
        <Chip delay={0} style={{ left: 6, top: 28 }} icon={<Ticket size={15} color={colors.primary} />} text="₹40 entry" />
        <Chip delay={500} style={{ right: 4, top: 64 }} icon={<TrainFront size={15} color={colors.primary} />} text="JLN Stadium metro" />
        <Chip delay={900} style={{ left: 22, bottom: 18 }} icon={<Clock size={15} color={colors.primary} />} text="Sunrise – Sunset" />
      </View>
      <Txt w="bold" style={{ fontSize: 26, letterSpacing: -0.5, textAlign: 'center', marginTop: 4 }}>{tr('Wander smarter')}</Txt>
      <Txt style={{ color: colors.sub, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 6 }}>{tr('Ghummakad means a wanderer. See the fee, the timings and the way there before you leave home.')}</Txt>
      <View style={s.steps}>
        {[[Search, 'Find places'], [Ticket, 'Know fees and timings'], [Heart, 'Save and share']].map(([Icon, label], i) => {
          const I = Icon as typeof Search;
          return (
            <View key={i} style={s.step}>
              <View style={s.stepIcon}><I size={20} color={colors.primary} /></View>
              <Txt w="semi" style={{ fontSize: 12, textAlign: 'center', color: colors.text }}>{tr(label as string)}</Txt>
            </View>
          );
        })}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  stage: { height: 220, alignItems: 'center', justifyContent: 'center' },
  glowBig: { position: 'absolute', width: 210, height: 210, borderRadius: 105, backgroundColor: colors.primaryTint },
  glowSmall: { position: 'absolute', width: 140, height: 140, borderRadius: 70, backgroundColor: '#FFE8D6' },
  badge: { width: 120, height: 120, borderRadius: 60, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', shadowColor: '#46230A', shadowOpacity: 0.18, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, shadowColor: '#46230A', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  steps: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, marginBottom: 8, gap: 8 },
  step: { flex: 1, alignItems: 'center', gap: 8 },
  stepIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, borderRadius: 10, backgroundColor: colors.fill, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: '#333232' },
  phoneRow: { flexDirection: 'row', gap: 8 },
  cc: { minHeight: 48, borderRadius: 10, backgroundColor: colors.fill, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  or: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  link: { minHeight: 44, justifyContent: 'center' },
});
