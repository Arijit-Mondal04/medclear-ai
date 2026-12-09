import { FileText, Lock, MessageSquare, Sparkles } from 'lucide-react';

const STEPS = [
  {
    title: 'Add the numbers',
    description: 'Upload a report or enter your results.',
    Icon: FileText,
  },
  {
    title: 'Get a clear explanation',
    description:
      "See what each test measures and how the result compares with the lab's range.",
    Icon: Sparkles,
  },
  {
    title: 'Prep for your visit',
    description: 'Take a short list of questions to your doctor.',
    Icon: MessageSquare,
  },
];

export function HowItWorksCard() {
  return (
    <aside
      aria-label="What happens next"
      className="no-print flex flex-col justify-between rounded-2xl border border-[#E3DFD5] bg-[#FAF9F6] p-6 shadow-xs"
    >
      <div>
        <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#5A6C6C]">
          A Simple Three-Step Guide
        </p>
        <h2 className="mt-1.5 font-serif text-2xl font-normal tracking-tight text-[#102424]">
          What happens next
        </h2>

        <ol className="mt-5 space-y-4">
          {STEPS.map(({ title, description, Icon }, idx) => (
            <li key={idx} className="flex items-start gap-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E3DFD5] bg-[#F4F2EC] text-[#133C3E]">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#102424]">
                  {title}
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[#4E6161] sm:text-sm">
                  {description}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-6 flex items-center gap-2 rounded-xl bg-[#E6F0EC] px-3.5 py-2.5 text-xs font-medium text-[#133C3E]">
        <Lock className="h-3.5 w-3.5 shrink-0 text-[#133C3E]" aria-hidden="true" />
        <span>You can clear your session at any time.</span>
      </div>
    </aside>
  );
}
