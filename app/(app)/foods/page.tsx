import type { Metadata } from "next";
import { Suspense } from "react";
import { FoodList } from "@/components/food-list";
import { Loading } from "@/components/loading";
import { Page } from "@/components/page";
import { getFoods, requireProfile } from "@/lib/data";
import { todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: "Foods" };

export default function FoodsPage() {
  return (
    <Page>
      <div className="wrap pt-6 sm:pt-10">
        <h1 className="display mb-5 text-5xl leading-none sm:mb-8 sm:text-7xl">Foods</h1>
        <Suspense
          fallback={
            <>
              {intro}
              <Loading />
            </>
          }
        >
          <Foods />
        </Suspense>
      </div>
    </Page>
  );
}

const intro = (
  <p className="max-w-2xl text-lg leading-snug text-pretty text-soft">
    Things you eat often, with the numbers from the label. Log one here, or mention it when you describe a meal, such as
    &ldquo;2 scoops of whey&rdquo;, and your numbers are used instead of an estimate.
  </p>
);

async function Foods() {
  await requireProfile();
  return <FoodList foods={await getFoods()} today={todayIso()} intro={intro} />;
}
