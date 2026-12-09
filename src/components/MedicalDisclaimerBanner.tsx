import { Info } from 'lucide-react';

export function MedicalDisclaimerBanner() {
  return (
    <section
      aria-label="Medical Disclaimer"
      role="note"
      className="no-print mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6"
    >
      <div className="flex items-center gap-2.5 rounded-xl bg-[#E8F0EF] px-4 py-2.5 text-xs text-[#102424] shadow-2xs sm:text-sm">
        <Info
          className="h-4 w-4 shrink-0 text-[#133C3E]"
          aria-hidden="true"
        />
        <p>
          <span className="font-medium">Informational only.</span> MedClear AI
          does not diagnose or recommend treatment. Please consult a qualified
          healthcare professional.
        </p>
      </div>
    </section>
  );
}
