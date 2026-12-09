import type { ManualTestEntry } from '@/types/report';

export const SAMPLE_REPORT_HEADER = {
  patientName: 'Sample Patient (Synthetic Demo)',
  reportTitle: 'Sample CBC Report (Synthetic Demo Data)',
} as const;

export const SAMPLE_CBC_TESTS: ManualTestEntry[] = [
  {
    id: 'cbc-wbc',
    name: 'White Blood Cell Count (WBC)',
    value: '6.8',
    unit: 'x10^3/uL',
    referenceRange: '4.0 - 11.0',
  },
  {
    id: 'cbc-rbc',
    name: 'Red Blood Cell Count (RBC)',
    value: '4.15',
    unit: 'x10^6/uL',
    referenceRange: '4.20 - 5.40',
  },
  {
    id: 'cbc-hgb',
    name: 'Hemoglobin (Hgb)',
    value: '11.4',
    unit: 'g/dL',
    referenceRange: '12.0 - 16.0',
  },
  {
    id: 'cbc-hct',
    name: 'Hematocrit (Hct)',
    value: '34.8',
    unit: '%',
    referenceRange: '36.0 - 46.0',
  },
  {
    id: 'cbc-mcv',
    name: 'Mean Corpuscular Volume (MCV)',
    value: '84.0',
    unit: 'fL',
    referenceRange: '80.0 - 100.0',
  },
  {
    id: 'cbc-plt',
    name: 'Platelet Count',
    value: '245',
    unit: 'x10^3/uL',
    referenceRange: '150 - 400',
  },
];

export const SAMPLE_COMPARISON_REPORTS: {
  earlierDate: string;
  earlierTests: ManualTestEntry[];
  newerDate: string;
  newerTests: ManualTestEntry[];
} = {
  earlierDate: '2026-06-15',
  earlierTests: [
    {
      id: 'cmp-e-wbc',
      name: 'White Blood Cell Count (WBC)',
      value: '7.4',
      unit: 'x10^3/uL',
      referenceRange: '4.0 - 11.0',
    },
    {
      id: 'cmp-e-rbc',
      name: 'Red Blood Cell Count (RBC)',
      value: '4.35',
      unit: 'x10^6/uL',
      referenceRange: '4.20 - 5.40',
    },
    {
      id: 'cmp-e-hgb',
      name: 'Hemoglobin (Hgb)',
      value: '12.6',
      unit: 'g/dL',
      referenceRange: '12.0 - 16.0',
    },
    {
      id: 'cmp-e-hct',
      name: 'Hematocrit (Hct)',
      value: '37.2',
      unit: '%',
      referenceRange: '36.0 - 46.0',
    },
    {
      id: 'cmp-e-mcv',
      name: 'Mean Corpuscular Volume (MCV)',
      value: '84.0',
      unit: 'fL',
      referenceRange: '80.0 - 100.0',
    },
    {
      id: 'cmp-e-plt',
      name: 'Platelet Count',
      value: '230',
      unit: 'x10^3/uL',
      referenceRange: '150 - 400',
    },
    {
      id: 'cmp-e-ferritin',
      name: 'Ferritin',
      value: '28',
      unit: 'ng/mL',
      referenceRange: '15 - 150',
    },
  ],
  newerDate: '2026-12-01',
  newerTests: [
    {
      id: 'cmp-n-wbc',
      name: 'white blood cell count (wbc)',
      value: '6.8',
      unit: 'x10^3/uL',
      referenceRange: '4.0 - 11.0',
    },
    {
      id: 'cmp-n-rbc',
      name: 'Red Blood Cell Count (RBC)',
      value: '4.15',
      unit: 'x10^6/uL',
      referenceRange: '4.20 - 5.40',
    },
    {
      id: 'cmp-n-hgb',
      name: 'Hemoglobin (Hgb)',
      value: '11.4',
      unit: 'g/dL',
      referenceRange: '12.0 - 16.0',
    },
    {
      id: 'cmp-n-hct',
      name: 'Hematocrit (Hct)',
      value: '34.8',
      unit: '%',
      referenceRange: '36.0 - 46.0',
    },
    {
      id: 'cmp-n-mcv',
      name: 'Mean Corpuscular Volume (MCV)',
      value: '84.0',
      unit: 'fL',
      referenceRange: '80.0 - 100.0',
    },
    {
      id: 'cmp-n-plt',
      name: 'Platelet Count',
      value: '255',
      unit: 'x10^3/uL',
      referenceRange: '150 - 400',
    },
    {
      id: 'cmp-n-b12',
      name: 'Vitamin B12',
      value: '390',
      unit: 'pg/mL',
      referenceRange: '200 - 900',
    },
  ],
};
