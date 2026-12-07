/// <reference types="vite/client" />

declare module "@phosphor-icons/react" {
  import type { ComponentType, SVGProps } from "react";
  export interface IconProps extends SVGProps<SVGSVGElement> {
    size?: number | string;
    weight?: "thin" | "light" | "regular" | "bold" | "fill" | "duotone";
    color?: string;
    mirrored?: boolean;
  }
  export type Icon = ComponentType<IconProps>;
  export const ArrowUp: Icon;
  export const Brain: Icon;
  export const Camera: Icon;
  export const CaretDown: Icon;
  export const CaretRight: Icon;
  export const CaretUp: Icon;
  export const ChartBar: Icon;
  export const ChatCircleText: Icon;
  export const Check: Icon;
  export const CheckCircle: Icon;
  export const Clock: Icon;
  export const Code: Icon;
  export const Cpu: Icon;
  export const CurrencyDollar: Icon;
  export const Database: Icon;
  export const Flask: Icon;
  export const Gauge: Icon;
  export const GitBranch: Icon;
  export const Globe: Icon;
  export const Info: Icon;
  export const Lightning: Icon;
  export const ListChecks: Icon;
  export const LockKey: Icon;
  export const MagnifyingGlass: Icon;
  export const Microphone: Icon;
  export const Path: Icon;
  export const Play: Icon;
  export const Plus: Icon;
  export const Scales: Icon;
  export const ShieldCheck: Icon;
  export const ShieldSlash: Icon;
  export const SlidersHorizontal: Icon;
  export const Sparkle: Icon;
  export const Stop: Icon;
  export const VideoCamera: Icon;
  export const Warning: Icon;
  export const X: Icon;
}
