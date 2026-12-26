// The bio brightens word by word once, when it enters the viewport: 0.6 s in all, and at least 6:1 against the page at every moment.
// 'enter' mode (not 'scrub') so the text never fades back out when scrolling up.
import ScrollReveal from './ScrollReveal';

const TOTAL = 0.6, WORD = 0.3; // seconds

export default function RevealBio({ text }: { text: string }) {
  const words = text.trim().split(/\s+/).length;
  return (
    <ScrollReveal baseOpacity={0.6} enableBlur={false} baseRotation={0} containerClassName="bio-reveal" textClassName="bio-reveal-text"
      mode="enter" duration={WORD} stagger={(TOTAL - WORD) / Math.max(1, words - 1)}>
      {text}
    </ScrollReveal>
  );
}
