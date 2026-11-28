"use client";

import { AddressSearchCredit } from "@/shared/components/AddressSearchCredit";

import { useState, useEffect, useRef, useTransition, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Search,
  LocateFixed,
  Car,
  CalendarDays,
  Plane,
  CalendarClock,
  Users,
  Package,
  ArrowRight,
  Loader2,
  MapPin,
} from "lucide-react";
import { PublicHeading, PublicPage } from "@/shared/components/public/PublicPage";
import styles from "@/shared/components/public/public-page.module.css";

interface ServiceCardItem {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  vehicleArt?: boolean;
  icon: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;
  route: string;
}

const KAZIRANGA = "Kaziranga National Park, Assam";
const KAZIRANGA_BOOKING = `/book?drop=${encodeURIComponent(KAZIRANGA)}&dropLat=26.5775&dropLng=93.1711&category=cars&service=outstation&fresh=true`;

const EXPLORE_SERVICES: ServiceCardItem[] = [
  {
    id: "daily-rides",
    title: "Daily Rides",
    subtitle: "From the market to the office",
    image: "/vehicle-art/auto.webp",
    vehicleArt: true,
    icon: Car,
    route: "/book?category=cars&fresh=true",
  },
  {
    id: "outstation",
    title: "Outstation",
    subtitle: "Make a day of it beyond the city",
    image: "/explore/explore_outstation.webp?v=photo-1",
    icon: CalendarDays,
    route: "/book?category=cars&service=outstation&fresh=true",
  },
  {
    id: "airport",
    title: "Airport Transfers",
    subtitle: "To and from Guwahati airport",
    image: "/explore/explore_airport.webp?v=photo-1",
    icon: Plane,
    route:
      "/book?drop=Lokpriya+Gopinath+Bordoloi+International+Airport,+Guwahati&dropLat=26.1061&dropLng=91.5859&category=cars&fresh=true",
  },
  {
    id: "schedule",
    title: "Schedule Booking",
    subtitle: "Set a pickup for later",
    image: "/explore/explore_schedule.webp?v=photo-1",
    icon: CalendarClock,
    route: "/book?reserve=true&fresh=true",
  },
  {
    id: "group",
    title: "Join a group ride",
    subtitle: "Use an invite code from the trip organiser",
    image: "/vehicle-art/priority.webp",
    vehicleArt: true,
    icon: Users,
    route: "/group/join",
  },
  {
    id: "cargo",
    title: "Parcel & Cargo",
    subtitle: "For parcels, stock and small moves",
    image: "/vehicle-art/loading.webp",
    vehicleArt: true,
    icon: Package,
    route: "/book?category=trucks&serviceMode=logistics&fresh=true",
  },
];

type Suggestion = { place_id?: string; title?: string; name?: string; description?: string; subtitle?: string; lat?: number; lng?: number };

export default function ExplorePage() {
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [isLocating, setIsLocating] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [searchMessage, setSearchMessage] = useState("");
  const [locationMessage, setLocationMessage] = useState("");
  const [isOpening, startOpening] = useTransition();
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const activeOption = useRef<HTMLLIElement>(null);
  const dropdownOpen = showDropdown && suggestions.length > 0;

  function closeSuggestions() {
    setShowDropdown(false);
    setActiveSuggestion(-1);
    setIsSearching(false);
    setSearchMessage("");
  }

  useEffect(() => {
    activeOption.current?.scrollIntoView({ block: "nearest" });
  }, [activeSuggestion]);

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        closeSuggestions();
      }
    };
    document.addEventListener("pointerdown", handleClickOutside);
    return () => document.removeEventListener("pointerdown", handleClickOutside);
  }, []);

  // Places autocomplete debounced search
  useEffect(() => {
    const trimmed = query.trim();
    if (!showDropdown || trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(
          `/api/places?action=autocomplete&input=${encodeURIComponent(trimmed)}&country=in`, { signal: controller.signal }
        );
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!res.ok || !Array.isArray(data?.predictions)) throw new Error();
        const matches = data.predictions.filter((item: Suggestion) => item?.title || item?.name || item?.description).slice(0, 6);
        setSuggestions(matches);
        setSearchMessage(matches.length
          ? `${matches.length} suggested ${matches.length === 1 ? "destination" : "destinations"}. Use arrow keys to browse.`
          : "No suggestions found. Try a nearby landmark or continue with your entry.");
      } catch {
        if (!controller.signal.aborted) {
          setSuggestions([]);
          setSearchMessage("Suggestions are unavailable. You can still continue with your entry.");
        }
      } finally {
        if (!controller.signal.aborted) setIsSearching(false);
      }
    }, 280);

    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, showDropdown]);

  function openPlanner(draft: { pickup?: string; pickupLat?: number; pickupLng?: number; drop?: string; dropLat?: number; dropLng?: number }) {
    if (isOpening) return;
    const params = new URLSearchParams({ category: "cars", fresh: "true" });
    for (const [key, value] of Object.entries(draft)) params.set(key, String(value));
    closeSuggestions();
    startOpening(() => router.push(`/book?${params.toString()}`));
  }

  function handleCurrentLocationClick() {
    if (isLocating || isOpening) return;
    closeSuggestions();
    setLocationMessage("");
    if (!navigator.geolocation) {
      setLocationMessage("Current location is unavailable. Find rides to enter your pickup manually.");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude } }) => {
        // Coordinates are sufficient to continue, even if reverse geocoding is offline.
        openPlanner({
          pickup: "Current location", pickupLat: latitude, pickupLng: longitude,
          ...(query.trim() ? { drop: query.trim() } : {}),
        });
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
        setLocationMessage("We couldn’t access your current location. Find rides to enter your pickup manually.");
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  function handleSelectSuggestion(item: Suggestion) {
    const placeName = item.title || item.name || item.description;
    if (!placeName) return;
    openPlanner({
      drop: placeName,
      ...(typeof item.lat === "number" && typeof item.lng === "number"
        ? { dropLat: item.lat, dropLng: item.lng }
        : {}),
    });
  }

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isLocating) return;
    openPlanner(query.trim() ? { drop: query.trim() } : {});
  }

  return (
    <PublicPage>
      <PublicHeading label="Explore / Assam" title="Where are you headed?">
        A quick errand in Guwahati, a lift to the airport, or a weekend away. Find a ride for the day you have planned.
      </PublicHeading>

      <div className={styles.serviceSearch} ref={searchContainerRef} onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) closeSuggestions();
      }}>
        <label className={styles.searchLabel} htmlFor="explore-destination">Destination</label>
        <form onSubmit={handleSearchSubmit} className={styles.searchForm} role="search" aria-label="Find a destination">
          <Search size={20} aria-hidden="true" />
          <input
            id="explore-destination"
            value={query}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={dropdownOpen}
            aria-controls={dropdownOpen ? "explore-suggestions" : undefined}
            aria-activedescendant={dropdownOpen && activeSuggestion >= 0 ? `explore-option-${activeSuggestion}` : undefined}
            onChange={(e) => {
              const value = e.target.value;
              setLocationMessage("");
              setQuery(value);
              setSuggestions([]);
              setActiveSuggestion(-1);
              setSearchMessage("");
              setIsSearching(value.trim().length >= 2);
              setShowDropdown(value.trim().length >= 2);
            }}
            onFocus={() => {
              if (query.trim().length >= 2 && !isLocating) setShowDropdown(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && showDropdown) {
                e.preventDefault();
                closeSuggestions();
              }
              if (!dropdownOpen) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setActiveSuggestion((previous) => e.key === "ArrowDown"
                  ? (previous + 1) % suggestions.length
                  : (previous <= 0 ? suggestions.length - 1 : previous - 1));
              } else if (e.key === "Enter" && activeSuggestion >= 0) {
                e.preventDefault();
                handleSelectSuggestion(suggestions[activeSuggestion]);
              }
            }}
            placeholder="Enter a destination"
            autoComplete="off"
            readOnly={isLocating || isOpening}
          />
          <button type="button" className={styles.iconButton} onClick={handleCurrentLocationClick} aria-disabled={isLocating || isOpening} aria-label="Use current location as pickup" title="Use current location as pickup">
            {isLocating ? <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <LocateFixed size={18} aria-hidden="true" />}
          </button>
          <button type="submit" className={styles.action} aria-disabled={isLocating || isOpening}>{isOpening ? "Opening trip planner…" : "Find rides"}</button>
        </form>
        <p className={styles.searchFeedback} role="status">
          {isOpening ? "Opening the trip planner." : isLocating ? "Finding your current location…" : locationMessage || (isSearching ? "Looking for destinations…" : searchMessage)}
        </p>
        {dropdownOpen && (
          <div className={styles.searchList}>
            <ul id="explore-suggestions" role="listbox" aria-label="Suggested destinations">
              {suggestions.map((item, idx) => (
                <li
                  ref={idx === activeSuggestion ? activeOption : undefined}
                  id={`explore-option-${idx}`}
                  key={item.place_id || idx}
                  role="option"
                  aria-selected={idx === activeSuggestion}
                  onPointerDown={(event) => { if (event.pointerType === "mouse") event.preventDefault(); }}
                  onClick={() => handleSelectSuggestion(item)}
                >
                  <MapPin size={17} aria-hidden="true" />
                  <span>
                    <strong>{item.title || item.name || item.description}</strong>
                    {item.subtitle ? <small>{item.subtitle}</small> : null}
                  </span>
                </li>
              ))}
            </ul>
            <AddressSearchCredit geoapify={suggestions.some((item) => item.place_id?.startsWith("geo_"))} />
          </div>
        )}
      </div>

      <section aria-label="Ride options" className={styles.cardGrid}>
        {EXPLORE_SERVICES.map((service, index) => (
          <Link href={service.route} key={service.id} className={styles.card}>
            <div className={service.vehicleArt ? `${styles.studioTile} ${styles.serviceStudio}` : styles.cardImage}>
              <Image src={service.image} alt="" fill sizes="(max-width: 669px) 48vw, (max-width: 1250px) 31vw, 390px" />
            </div>
            <div className={styles.cardBody}>
              <p className={styles.number} aria-hidden="true">0{index + 1}</p>
              <h2 className={styles.cardName}>{service.title}</h2>
              <p className={styles.cardDescription}>{service.subtitle}</p>
              <div className={styles.cardMeta}>
                <service.icon size={16} aria-hidden="true" />
                <ArrowRight size={17} aria-hidden="true" />
              </div>
            </div>
          </Link>
        ))}
      </section>

      <Link href={KAZIRANGA_BOOKING} className={styles.getaway}>
        <div className={styles.getawayImage}>
          <Image src="/explore/explore_weekend_getaways.webp?v=photo-1" alt="" fill sizes="(max-width: 669px) 95vw, 55vw" />
        </div>
        <div className={styles.getawayText}>
          <p className={styles.kicker}>Out of town / Kaziranga</p>
          <h2 className={styles.sectionTitle}>Take the long way.</h2>
          <p className={styles.sectionNote}>Plan an outstation ride to Kaziranga National Park.</p>
          <span className={styles.textLink}>Plan a weekend ride <ArrowRight size={16} aria-hidden="true" /></span>
        </div>
      </Link>
    </PublicPage>
  );
}
