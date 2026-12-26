import type { Metadata } from "next";
import { Suspense } from "react";
import { FoodList } from "@/components/food-list";
import { Loading } from "@/components/loading";
import { getFoods, requireProfile } from "@/lib/data";
import { todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: "Foods" };

export default function FoodsPage() {
  return (
    <>
      <h1 className="display mb-3 text-4xl leading-none sm:text-5xl">Foods</h1>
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
    </>
  );
}

const intro = (
  <p className="max-w-2xl text-pretty text-soft">
    Things you eat often, with the numbers from the label. Log one here, or mention it when you describe a meal, such as
    &ldquo;2 scoops of whey&rdquo;, and your numbers are used instead of an estimate.
  </p>
);

async function Foods() {
  await requireProfile();
  return <FoodList foods={await getFoods()} today={todayIso()} intro={intro} />;
}
