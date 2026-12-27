import { Image } from "nsh";
import arrowLeft from "../../assets/icons/arrow-left.svg";
import search from "../../assets/icons/search.svg";
import slidersHorizontal from "../../assets/icons/sliders-horizontal.svg";
import moreHorizontal from "../../assets/icons/more-horizontal.svg";
import chevronRight from "../../assets/icons/chevron-right.svg";
import chevronDown from "../../assets/icons/chevron-down.svg";
import check from "../../assets/icons/check.svg";
import heart from "../../assets/icons/heart.svg";
import download from "../../assets/icons/download.svg";
import trash2 from "../../assets/icons/trash-2.svg";
import bookOpen from "../../assets/icons/book-open.svg";
import x from "../../assets/icons/x.svg";
import minus from "../../assets/icons/minus.svg";
import plus from "../../assets/icons/plus.svg";
import sun from "../../assets/icons/sun.svg";
import moon from "../../assets/icons/moon.svg";
import monitor from "../../assets/icons/monitor.svg";
import wifiOff from "../../assets/icons/wifi-off.svg";
import eyeOff from "../../assets/icons/eye-off.svg";
import database from "../../assets/icons/database.svg";
import info from "../../assets/icons/info.svg";
import settings from "../../assets/icons/settings.svg";
import library from "../../assets/icons/library.svg";
import compass from "../../assets/icons/compass.svg";
import history from "../../assets/icons/history.svg";
import list from "../../assets/icons/list.svg";
import cloudOff from "../../assets/icons/cloud-off.svg";
import copy from "../../assets/icons/copy.svg";
import refreshCw from "../../assets/icons/refresh-cw.svg";
import circleAlert from "../../assets/icons/circle-alert.svg";
import circleCheck from "../../assets/icons/circle-check.svg";
import externalLink from "../../assets/icons/external-link.svg";
import { color as palette } from "./theme";

const ICONS = {
  "arrow-left": arrowLeft,
  search,
  "sliders-horizontal": slidersHorizontal,
  "more-horizontal": moreHorizontal,
  "chevron-right": chevronRight,
  "chevron-down": chevronDown,
  check,
  heart,
  "download": download,
  "trash-2": trash2,
  "book-open": bookOpen,
  x,
  minus,
  plus,
  sun,
  moon,
  monitor,
  "wifi-off": wifiOff,
  "eye-off": eyeOff,
  database,
  info,
  settings,
  library,
  compass,
  history,
  list,
  "cloud-off": cloudOff,
  copy,
  "refresh-cw": refreshCw,
  "circle-alert": circleAlert,
  "circle-check": circleCheck,
  "external-link": externalLink,
} as const;

export type IconName = keyof typeof ICONS;
export type IconSize = "sm" | "md" | "lg";

const SIZES: Record<IconSize, number> = { sm: 16, md: 20, lg: 24 };

/** One Lucide icon, tinted with a token color (defaults to foreground). */
export function Icon(props: { name: IconName; size?: IconSize; color?: string }) {
  const px = SIZES[props.size ?? "md"];
  return (
    <Image
      src={ICONS[props.name]}
      accessibilityElementsHidden
      style={{ width: px, height: px, tintColor: props.color ?? palette.fg() }}
    />
  );
}
