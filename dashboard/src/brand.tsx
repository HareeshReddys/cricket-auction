import { ArrowUpRight } from "lucide-react";
import brand from "../brand.json";
import { route } from "./client";
export { brand };

export function BrandLogo({ edition = "CRICKET & COMMUNITY" }: { edition?: string }) {
  return <a className="logo creator-logo" href={route("/")} aria-label={brand.dashboardName + " home"}><span className="creator-monogram" aria-hidden="true">a<span>.</span></span><span className="creator-wordmark">{brand.dashboardName}<small>{edition}</small></span></a>;
}
export function FollowButton() {
  return <a className="follow-button" href={brand.instagram} target="_blank" rel="noopener noreferrer" aria-label={"Follow " + brand.instagramHandle + " on Instagram"}>Follow <span>{brand.instagramHandle}</span><ArrowUpRight size={14} /></a>;
}
