import { Level } from "@/components/level";

/** What the sign-in and sign-up forms sit on. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="relative isolate min-h-dvh lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] lg:items-center">
      <Level
        level={0.42}
        className="absolute inset-0 -z-10"
        face={
          <div className="wrap absolute inset-0">
            <div className="flex h-full flex-col justify-start pt-10 lg:justify-center lg:pt-0">
              <p className="display -ml-[0.04em] text-[24vw] leading-[0.8] lg:text-[16vw]">mewcro</p>
              <p className="display mt-6 max-w-lg text-2xl leading-tight lg:mt-10 lg:text-4xl">
                See the gap between what you burn and what you eat
              </p>
            </div>
          </div>
        }
      />
      <div className="flex justify-center px-4 pt-60 pb-10 lg:col-start-2 lg:px-12 lg:py-10">{children}</div>
    </main>
  );
}
