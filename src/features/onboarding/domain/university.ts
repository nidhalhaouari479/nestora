export type University = {
  id: string;
  name: string;
  shortName: string;
  areas: string[];
  image: string;
  imagePosition: string;
  // Partner faculty: discount on the rent once the student's faculty is verified.
  partner?: { discountPct: number; discountMonths: number } | null;
};
