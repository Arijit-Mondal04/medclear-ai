interface MedClearLogoProps {
  className?: string;
}

/**
 * Extracted MedClear AI folded document + checkmark icon mark from the brand lockup.
 */
export function MedClearLogo({ className = 'h-7 w-7' }: MedClearLogoProps) {
  return (
    <svg
      viewBox="20 15 76 76"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path d="M28 18H54L70 34V78H28Z" fill="#F6F3EC" />
      <path d="M54 18V34H70Z" fill="#B7D3C6" />
      <rect x="35" y="43" width="28" height="7" rx="3.5" fill="#E6F36B" />
      <rect x="35" y="58" width="28" height="5" rx="2.5" fill="#6FAF9A" />
      <circle
        cx="50"
        cy="60.5"
        r="5"
        fill="#12403C"
        stroke="#F6F3EC"
        strokeWidth="2"
      />
      <circle
        cx="72"
        cy="72"
        r="14"
        fill="#E6F36B"
        stroke="#12403C"
        strokeWidth="3"
      />
      <path
        d="M65.5 72.5L70.5 77.5L79 67"
        fill="none"
        stroke="#12403C"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
