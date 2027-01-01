"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ScanBarcode, X } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { num } from "@/lib/format";
import { saveScanned } from "@/lib/local/actions";
import { caloriesLookOff } from "@/lib/nutrition";
import { findProduct, productItem, productPage, readBarcode, type Product } from "@/lib/products";
import type { Item } from "@/lib/schemas";
import { Field, Problem } from "./field";
import { NumberInput } from "./number-input";
import { Button } from "./ui/button";

type Props = {
  /** The button that adds the food, such as "Log 306 kcal". */
  addLabel: (item: Item) => string;
  onAdd: (item: Item) => void;
  /** Opens the food where its numbers can be changed first. */
  onEdit?: (item: Item) => void;
  /** For a product that can't be found. */
  onByHand: () => void;
};

/** A button that opens the camera, reads the barcode on a packet and looks up its nutrition. */
export function ScanFood({ disabled, iconOnly, ...props }: Props & { disabled?: boolean; iconOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const closing =
    <Args extends unknown[]>(then: (...args: Args) => void) =>
    (...args: Args) => {
      setOpen(false);
      then(...args);
    };
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        render={
          iconOnly ? (
            <Button variant="link" className="size-11 p-0" disabled={disabled} aria-label="Scan barcode" title="Scan barcode" />
          ) : (
            <Button size="sm" variant="outline" className="gap-2" disabled={disabled} />
          )
        }
      >
        <ScanBarcode aria-hidden className={iconOnly ? "size-6" : "size-4"} />
        {!iconOnly && "Scan barcode"}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/50 transition-opacity duration-250 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-3xl bg-card p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none transition-[translate,opacity] duration-350 ease-fluid data-ending-style:translate-y-full data-starting-style:translate-y-full motion-reduce:transition-opacity sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[28rem] sm:-translate-1/2 sm:rounded-3xl sm:p-6 sm:data-ending-style:-translate-y-[46%] sm:data-ending-style:opacity-0 sm:data-starting-style:-translate-y-[46%] sm:data-starting-style:opacity-0">
          <div className="mb-4 flex items-center justify-between gap-4">
            <Dialog.Title className="title">Scan barcode</Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              className="-mr-2 grid size-10 shrink-0 place-items-center rounded-full transition-colors duration-150 hover:bg-fill"
            >
              <X aria-hidden className="size-5" />
            </Dialog.Close>
          </div>
          <Scan
            addLabel={props.addLabel}
            onAdd={closing(props.onAdd)}
            onEdit={props.onEdit && closing(props.onEdit)}
            onByHand={closing(props.onByHand)}
          />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Scan({ onByHand, ...props }: Props) {
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState("");
  const [hint, setHint] = useState("");
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState("");
  const [product, setProduct] = useState<Product | null>(null);

  async function look(code: string) {
    setLooking(true);
    setHint("");
    setTypedError("");
    const result = await findProduct(code);
    if (result.ok) {
      setProduct(result.product);
      // The packet can still be logged when this fails, and the next scan tries again.
      void saveScanned(result.product);
    } else setProblem(result.error);
    setLooking(false);
  }

  function scanned(text: string) {
    const code = readBarcode(text);
    if (code) look(code);
    else setHint("That code has no product number in it. Try the striped barcode.");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const code = readBarcode(typed);
    if (code) look(code);
    else setTypedError("Check the digits. It's usually 13 of them, or 8 on small packets.");
  }

  function again() {
    setProduct(null);
    setProblem("");
    setTyped("");
  }

  if (looking) {
    return (
      <p role="status" className="grid min-h-40 place-items-center text-soft">
        Looking it up…
      </p>
    );
  }
  if (product) return <Found product={product} {...props} onAgain={again} />;
  if (problem) {
    return (
      <>
        <Problem>{problem}</Problem>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button onClick={onByHand}>Enter by hand</Button>
          <Button variant="outline" onClick={again}>
            Scan again
          </Button>
        </div>
      </>
    );
  }
  return (
    <>
      <Camera onRead={scanned} hint={hint || "Point the camera at the barcode on the packet."} />
      <form onSubmit={submit} noValidate className="mt-5 flex items-start gap-3 border-t pt-4">
        <Field
          className="min-w-0 flex-1"
          label="Or type the number under it"
          inputMode="numeric"
          autoComplete="off"
          placeholder="8901058851298"
          value={typed}
          error={typedError || undefined}
          onChange={(event) => {
            setTyped(event.target.value);
            setTypedError("");
          }}
        />
        <Button type="submit" variant="outline" className="mt-[1.625rem] h-11" disabled={!typed.trim()}>
          Look up
        </Button>
      </form>
    </>
  );
}

const CAMERA_BLOCKED = "The camera is blocked. Allow it for this site in your browser's settings, or type the number below.";
const NO_CAMERA = "There's no camera to use here. Type the number below instead.";
const NO_READER = "The scanner didn't load. Close the app and open it again, or type the number below.";

/** Shows the back camera and reports what every code in view says, until it's taken off the screen. */
function Camera({ onRead, hint }: { onRead: (text: string) => void; hint: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState("");
  const read = useEffectEvent(onRead);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout>;

    async function start(view: HTMLVideoElement) {
      // Also missing on plain http, such as a phone opening the dev server.
      if (!navigator.mediaDevices?.getUserMedia) return setProblem(NO_CAMERA);
      const reader = import("@/lib/scan-code").catch(() => null);
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        });
      } catch (error) {
        if (!stopped) setProblem((error as Error).name === "NotAllowedError" ? CAMERA_BLOCKED : NO_CAMERA);
        return;
      }
      if (stopped) return stop();
      view.srcObject = stream;
      // Closing the dialog interrupts this, which is fine.
      await view.play().catch(() => {});

      const loaded = await reader;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      const look = async () => {
        if (stopped) return;
        try {
          if (!loaded || !context) throw new Error("No reader");
          if (view.videoWidth) {
            canvas.width = view.videoWidth;
            canvas.height = view.videoHeight;
            context.drawImage(view, 0, 0);
            const text = await loaded.scanCode(context.getImageData(0, 0, canvas.width, canvas.height));
            if (stopped) return;
            if (text) read(text);
          }
        } catch {
          if (stopped) return;
          stop();
          return setProblem(NO_READER);
        }
        timer = setTimeout(look, 120);
      };
      look();
    }

    function stop() {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    }

    start(video.current!);
    return stop;
  }, []);

  if (problem) return <Problem>{problem}</Problem>;
  return (
    <>
      <div className="relative aspect-4/3 overflow-hidden rounded-2xl bg-ink">
        <video ref={video} muted playsInline aria-label="Camera" className="size-full object-cover" />
        <span aria-hidden className="absolute inset-x-[12%] inset-y-[28%] rounded-2xl border-2 border-white/80" />
      </div>
      <p role="status" className="mt-3 text-sm text-soft">
        {hint}
      </p>
    </>
  );
}

function Found({
  product,
  addLabel,
  onAdd,
  onEdit,
  onAgain,
}: Omit<Props, "onByHand"> & { product: Product; onAgain: () => void }) {
  const { serving, unit, per100 } = product;
  const [grams, setGrams] = useState(serving ?? 100);
  const item = productItem(product, grams);
  const off = caloriesLookOff(per100);
  const tooMuch = grams > 5000;
  const canAdd = grams > 0 && !tooMuch;
  return (
    <>
      <p className="text-lg leading-snug font-semibold break-words">{per100.name}</p>
      <p className="mt-0.5 text-sm text-soft">
        {num(per100.calories)} kcal per 100 {unit}.{" "}
        <a className="underline" href={productPage(product.code)} target="_blank" rel="noreferrer">
          From Open Food Facts
        </a>
      </p>

      <div className="mt-4 grid grid-cols-2 gap-3">
        {serving && (
          <label className="text-sm font-medium">
            Servings of {num(serving, Number.isInteger(serving) ? 0 : 1)} {unit}
            <NumberInput
              className="field mt-1.5 font-normal"
              value={Number((grams / serving).toFixed(2))}
              onValue={(count) => setGrams(Number((count * serving).toFixed(1)))}
            />
          </label>
        )}
        <label className="text-sm font-medium">
          {unit === "ml" ? "Amount in ml" : "Weight in g"}
          <NumberInput className="field mt-1.5 font-normal" value={grams} onValue={setGrams} />
        </label>
      </div>

      <div aria-live="polite" className="mt-4 rounded-2xl bg-fill px-4 py-3">
        <p className="display text-3xl leading-none">{num(item.calories)} kcal</p>
        <p className="mt-2 text-sm text-soft">
          Protein {num(item.protein_g)} g, carbs {num(item.carbs_g)} g, fat {num(item.fat_g)} g, fiber {num(item.fiber_g)} g
        </p>
      </div>

      <div className="mt-4">
        <Problem>
          {tooMuch
            ? "Enter 5,000 or less."
            : off
              ? "These calories don't match the protein, carbs and fat. Check them against the packet."
              : null}
        </Problem>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {off && onEdit ? (
            <>
              <Button disabled={!canAdd} onClick={() => onEdit(item)}>
                Fix the numbers
              </Button>
              <Button variant="link" size="text" disabled={!canAdd} onClick={() => onAdd(item)}>
                {addLabel(item)}
              </Button>
            </>
          ) : (
            <>
              <Button disabled={!canAdd} onClick={() => onAdd(item)}>
                {addLabel(item)}
              </Button>
              {onEdit && (
                <Button variant="link" size="text" disabled={!canAdd} onClick={() => onEdit(item)}>
                  Edit first
                </Button>
              )}
            </>
          )}
          <Button variant="link" size="text" onClick={onAgain}>
            Scan another
          </Button>
        </div>
      </div>
    </>
  );
}
