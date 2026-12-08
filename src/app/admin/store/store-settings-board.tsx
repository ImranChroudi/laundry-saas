"use client";

import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  ImageIcon,
  Save,
  Store,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { saveStoreSettingsAction } from "@/actions/store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { StoreBranch, StoreSettingsRow } from "@/lib/store";

export function StoreSettingsBoard({
  dict,
  organizationSlug,
  organizationName,
  settings,
  branches,
}: {
  dict: Dict;
  organizationSlug: string;
  organizationName: string;
  settings: StoreSettingsRow | null;
  branches: StoreBranch[];
}) {
  const t = dict.store.admin;
  const [pending, startTransition] = useTransition();
  const [copied, setCopied] = useState(false);

  const [displayName, setDisplayName] = useState(
    settings?.display_name ?? organizationName
  );
  const [tagline, setTagline] = useState(settings?.tagline ?? "");
  const [description, setDescription] = useState(settings?.description ?? "");
  const [logoUrl, setLogoUrl] = useState(settings?.logo_url ?? "");
  const [coverUrl, setCoverUrl] = useState(settings?.cover_url ?? "");
  const [phone, setPhone] = useState(settings?.phone ?? "");
  const [whatsapp, setWhatsapp] = useState(settings?.whatsapp ?? "");
  const [address, setAddress] = useState(settings?.address ?? "");
  const [city, setCity] = useState(settings?.city ?? "");
  const [openingHours, setOpeningHours] = useState(
    settings?.opening_hours ?? ""
  );
  const [defaultBranchId, setDefaultBranchId] = useState(
    settings?.default_branch_id ??
      branches.find((branch) => branch.is_active)?.id ??
      branches[0]?.id ??
      ""
  );
  const [offersDelivery, setOffersDelivery] = useState(
    settings?.offers_delivery ?? false
  );
  const [deliveryFee, setDeliveryFee] = useState(
    String(settings?.delivery_fee ?? 0)
  );
  const [minOrder, setMinOrder] = useState(String(settings?.min_order ?? 0));
  const [isPublished, setIsPublished] = useState(settings?.is_published ?? false);

  const publicPath = organizationSlug ? `/store/${organizationSlug}` : "";

  async function copyLink() {
    if (!publicPath || typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}${publicPath}`
      );
      setCopied(true);
      toast.success(t.copied);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t.genericError);
    }
  }

  function save() {
    startTransition(async () => {
      const result = await saveStoreSettingsAction({
        isPublished,
        displayName,
        tagline,
        description,
        logoUrl,
        coverUrl,
        phone,
        whatsapp,
        address,
        city,
        openingHours,
        defaultBranchId: defaultBranchId || null,
        offersDelivery,
        deliveryFee: Number(deliveryFee) || 0,
        minOrder: Number(minOrder) || 0,
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(t.saved);
    });
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading flex items-center gap-2 text-2xl font-bold">
            <Store className="text-primary size-6" />
            {t.title}
          </h1>
          <p className="text-muted-foreground max-w-2xl text-sm">
            {t.description}
          </p>
        </div>
        <Badge variant={isPublished ? "success" : "secondary"}>
          {isPublished ? t.statusPublished : t.statusDraft}
        </Badge>
      </div>

      {/* Public link */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-muted-foreground">
              {t.publicLink}
            </p>
            <p dir="ltr" className="truncate font-mono text-sm">
              {publicPath || "—"}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={copyLink}
            disabled={!publicPath}
          >
            {copied ? (
              <Check className="size-4" />
            ) : (
              <Copy className="size-4" />
            )}
            {copied ? t.copied : t.copy}
          </Button>
          {publicPath ? (
            <Button asChild variant="outline" size="sm">
              <a href={publicPath} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" />
                {t.open}
              </a>
            </Button>
          ) : null}
        </CardContent>
      </Card>

      {!isPublished ? (
        <div className="border-warning/40 bg-warning/10 rounded-xl border p-3 text-sm">
          {t.notPublishedHint}
        </div>
      ) : null}

      {branches.length === 0 ? (
        <div className="border-warning/40 bg-warning/10 rounded-xl border p-3 text-sm">
          {t.branchRequired}
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-5">
          {/* Identity */}
          <Card>
            <CardHeader>
              <CardTitle>{t.settingsTitle}</CardTitle>
              <p className="text-muted-foreground text-sm">{t.settingsHint}</p>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="store-name">{t.displayName}</Label>
                  <Input
                    id="store-name"
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder={t.displayNamePlaceholder}
                    maxLength={120}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="store-tagline">{t.tagline}</Label>
                  <Input
                    id="store-tagline"
                    value={tagline}
                    onChange={(event) => setTagline(event.target.value)}
                    placeholder={t.taglinePlaceholder}
                    maxLength={160}
                  />
                </div>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="store-description">{t.about}</Label>
                <Textarea
                  id="store-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder={t.aboutPlaceholder}
                  rows={4}
                  maxLength={2000}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="store-logo">{t.logoUrl}</Label>
                  <Input
                    id="store-logo"
                    value={logoUrl}
                    onChange={(event) => setLogoUrl(event.target.value)}
                    placeholder="https://…"
                    dir="ltr"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="store-cover">{t.coverUrl}</Label>
                  <Input
                    id="store-cover"
                    value={coverUrl}
                    onChange={(event) => setCoverUrl(event.target.value)}
                    placeholder="https://…"
                    dir="ltr"
                  />
                </div>
              </div>
              <p className="text-muted-foreground -mt-2 text-xs">
                {t.imageHint}
              </p>
            </CardContent>
          </Card>

          {/* Contact */}
          <Card>
            <CardHeader>
              <CardTitle>{dict.store.public.contact}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="store-phone">{t.phone}</Label>
                  <Input
                    id="store-phone"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="05XXXXXXXX"
                    dir="ltr"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="store-whatsapp">{t.whatsapp}</Label>
                  <Input
                    id="store-whatsapp"
                    value={whatsapp}
                    onChange={(event) => setWhatsapp(event.target.value)}
                    placeholder="06XXXXXXXX"
                    dir="ltr"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="store-city">{t.city}</Label>
                  <Input
                    id="store-city"
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                    placeholder="Agadir"
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="store-hours">{t.openingHours}</Label>
                  <Input
                    id="store-hours"
                    value={openingHours}
                    onChange={(event) => setOpeningHours(event.target.value)}
                    placeholder={t.openingHoursPlaceholder}
                  />
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="store-address">{t.address}</Label>
                <Input
                  id="store-address"
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="Rue, quartier, numéro…"
                />
              </div>
            </CardContent>
          </Card>

          {/* Orders */}
          <Card>
            <CardHeader>
              <CardTitle>{dict.store.public.order.title}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="store-branch">{t.defaultBranch}</Label>
                <select
                  id="store-branch"
                  value={defaultBranchId}
                  onChange={(event) => setDefaultBranchId(event.target.value)}
                  className="bg-background text-foreground focus-visible:ring-ring h-10 w-full cursor-pointer rounded-xl border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none"
                >
                  <option value="">{t.noBranch}</option>
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                      {!branch.is_active ? " (—)" : ""}
                    </option>
                  ))}
                </select>
                <p className="text-muted-foreground text-xs">
                  {t.defaultBranchHint}
                </p>
              </div>

              <div className="flex items-start justify-between gap-4 rounded-xl border p-3">
                <div className="grid gap-0.5">
                  <span className="text-sm font-medium">{t.offersDelivery}</span>
                  <span className="text-muted-foreground text-xs">
                    {t.offersDeliveryHint}
                  </span>
                </div>
                <Switch
                  checked={offersDelivery}
                  onCheckedChange={setOffersDelivery}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor="store-delivery-fee">{t.deliveryFee}</Label>
                  <Input
                    id="store-delivery-fee"
                    type="number"
                    min={0}
                    step="0.01"
                    value={deliveryFee}
                    onChange={(event) => setDeliveryFee(event.target.value)}
                    disabled={!offersDelivery}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="store-min-order">{t.minOrder}</Label>
                  <Input
                    id="store-min-order"
                    type="number"
                    min={0}
                    step="0.01"
                    value={minOrder}
                    onChange={(event) => setMinOrder(event.target.value)}
                  />
                </div>
              </div>

              <div className="flex items-start justify-between gap-4 rounded-xl border p-3">
                <div className="grid gap-0.5">
                  <span className="text-sm font-medium">{t.published}</span>
                  <span className="text-muted-foreground text-xs">
                    {t.publishedHint}
                  </span>
                </div>
                <Switch checked={isPublished} onCheckedChange={setIsPublished} />
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="button" onClick={save} disabled={pending}>
              <Save className="size-4" />
              {pending ? t.saving : t.save}
            </Button>
          </div>
        </div>

        {/* Live preview */}
        <div className="grid content-start gap-2 xl:sticky xl:top-[73px]">
          <p className="text-muted-foreground flex items-center gap-1.5 px-1 text-xs">
            <Eye className="size-3.5" />
            {t.previewNote}
          </p>
          <Card className="overflow-hidden">
            <div className="relative h-32 bg-gradient-to-br from-primary/80 to-info/70">
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt=""
                  className="size-full object-cover"
                />
              ) : (
                <div className="grid size-full place-items-center text-primary-foreground/80">
                  <ImageIcon className="size-8" />
                </div>
              )}
            </div>
            <CardContent className="relative -mt-8 grid gap-2 p-4">
              <div className="border-background bg-card grid size-14 place-items-center overflow-hidden rounded-2xl border-4 shadow-sm">
                {logoUrl ? (
                  <img src={logoUrl} alt="" className="size-full object-cover" />
                ) : (
                  <Store className="text-primary size-6" />
                )}
              </div>
              <div>
                <p className="font-heading text-lg font-bold">
                  {displayName || organizationName}
                </p>
                {tagline ? (
                  <p className="text-muted-foreground text-sm">{tagline}</p>
                ) : null}
                <p className="text-muted-foreground mt-1 text-xs">
                  {[city, openingHours].filter(Boolean).join(" · ")}
                </p>
              </div>
              {description ? (
                <p className="text-muted-foreground line-clamp-4 text-sm">
                  {description}
                </p>
              ) : null}
              <div className="mt-1 flex flex-wrap gap-1.5">
                <Badge variant="info">{dict.store.public.orderOnline}</Badge>
                {offersDelivery ? (
                  <Badge variant="secondary">
                    {dict.store.public.order.delivery}
                  </Badge>
                ) : null}
              </div>
            </CardContent>
          </Card>
          <Button asChild variant="ghost" size="sm" className="justify-start">
            <Link href={publicPath || "#"} target={publicPath ? "_blank" : undefined}>
              <ExternalLink className="size-4" />
              {t.open}
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
