import type { Metadata } from "next";
import { Suspense } from "react";
import { FoodList } from "@/components/food-list";
import { Loading } from "@/components/loading";
import { getFoods, requireProfile } from "@/lib/data";
import { todayIso } from "@/lib/dates";

export const metadata: Metadata = { title: "Foods" };

export default function FoodsPage() {
  return (
    <div className="max-w-2xl">
      <h1 className="display mb-3 text-4xl leading-none sm:text-5xl">Foods</h1>
      <p className="mb-6 text-soft">
        Save the things you use often, with the numbers from the label. Log one from here, or mention it when you describe
        a meal, such as &ldquo;2 scoops of whey&rdquo;, and your numbers are used instead of an estimate.
      </p>
      <Suspense fallback={<Loading />}>
        <Foods />
      </Suspense>
    </div>
  );
}

async function Foods() {
  await requireProfile();
  return <FoodList foods={await getFoods()} today={todayIso()} />;
}
