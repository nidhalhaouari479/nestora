import { getSelectedUniversityFromCookie } from "@/features/onboarding/application/selected-university";
import { getListingCatalog } from "@/features/listings/infrastructure/listings-repository";
import { parseFilters } from "@/features/listings/application/listing-filters";
import { FiltersSheet } from "@/features/listings/presentation/FiltersSheet";
import HomePage from "../page";

// The filter window opens over the home page (dimmed behind it).
export default async function FiltersPage({ searchParams }: PageProps<"/explore/filters">) {
  const university = await getSelectedUniversityFromCookie();
  const [catalog, params] = await Promise.all([getListingCatalog(university.id), searchParams]);

  return (
    <>
      <div aria-hidden="true" inert>
        <HomePage />
      </div>
      <FiltersSheet catalog={catalog} initial={parseFilters(params)} />
    </>
  );
}
