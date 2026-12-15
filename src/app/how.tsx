import { Body, C, Card, H3, Icon, Line, P, Row, Small } from '@/components/ui';
import { inr, TIERS } from '@/lib/logic';

const STEPS = [
  { i: 'lock-closed' as const, t: 'Blocked, not paid', d: 'When you book, your bank blocks the deposit with a one-time UPI mandate, like a hotel hold. The money stays in your account. Maango never holds it.' },
  { i: 'camera-outline' as const, t: 'Photos at handover', d: 'You both check the item. The owner takes photos and enters your 4-digit code, which starts the rental.' },
  { i: 'return-down-back-outline' as const, t: 'Back on time: released', d: 'Once the owner confirms it\'s fine, the block is released. Late days cost the daily price each.' },
  { i: 'warning-outline' as const, t: 'Damaged: repair cost only', d: 'The owner sends a service-centre quote with photos. You accept or dispute; Maango decides from the evidence. Never more than the agreed value.' },
  { i: 'flag-outline' as const, t: 'Not returned', d: 'After 3 days late, the full deposit goes to the owner, the borrower is banned, and the owner gets an evidence pack for the police.' },
];

export default function How() {
  return (
    <Body>
      {STEPS.map(s => (
        <Card key={s.t}>
          <Row style={{ alignItems: 'flex-start' }}>
            <Icon name={s.i} size={24} color={C.green} />
            <Row style={{ flex: 1, flexDirection: 'column', alignItems: 'flex-start' }} gap={4}><H3>{s.t}</H3><P>{s.d}</P></Row>
          </Row>
        </Card>
      ))}
      <Card>
        <H3>Trust levels</H3>
        {TIERS.slice(1).map(t => (
          <Line key={t!.n} label={`Level ${t!.n} · ${t!.name}${t!.need ? ` (${t!.need}+ clean returns)` : ''}`} value={`${t!.rate * 100}% · up to ${inr(t!.max)}`} />
        ))}
        <Small>Deposit is a share of the agreed value, at least ₹500. UPI blocks go up to ₹10,000; above that a credit card hold is used.</Small>
      </Card>
      <Card>
        <H3>Who sets the value?</H3>
        <P>Maango estimates it from the price new, age and condition. Owners can go up to 20% higher freely. Above that they need a bill, or the listing shows it openly as the owner&apos;s own value next to Maango&apos;s estimate.</P>
      </Card>
    </Body>
  );
}
