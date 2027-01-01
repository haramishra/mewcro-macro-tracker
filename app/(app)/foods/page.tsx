import type { Metadata } from "next";
import { FoodList } from "@/components/food-list";
import { Page } from "@/components/page";

export const metadata: Metadata = { title: "Foods" };

export default function FoodsPage() {
  return (
    <Page>
      <div className="wrap pt-6 sm:pt-10">
        <h1 className="display mb-5 text-5xl leading-none sm:mb-8 sm:text-7xl">Foods</h1>
        <FoodList intro={intro} />
      </div>
    </Page>
  );
}

const intro = (
  <p className="max-w-2xl text-lg leading-snug text-pretty text-soft">
    Things you eat, with your own numbers. New foods are added when you log a meal or scan a packet. Log one here, or
    mention it when you describe a meal, such as &ldquo;2 scoops of whey&rdquo;, and its numbers are used instead of a new
    estimate.
  </p>
);
