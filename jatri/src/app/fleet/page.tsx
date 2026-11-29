import { ArrowRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { PublicHeading, PublicLink, PublicPage } from "@/shared/components/public/PublicPage";
import styles from "@/shared/components/public/public-page.module.css";
import { VEHICLE_OPTIONS, type VehicleOption } from "@/lib/vehicleConfig";

const catalog = Object.values(VEHICLE_OPTIONS);

function capacityLabel(option: VehicleOption) {
  if (typeof option.maxWeightKg === "number") {
    return `Up to ${option.maxWeightKg.toLocaleString("en-IN")} kg`;
  }
  if (option.passengerCapacity === 1) return "1 passenger";
  return `${option.passengerCapacity ?? 0} passengers`;
}

export default function FleetPage() {
  const passenger = catalog.filter(({ serviceMode }) => serviceMode === "passenger");
  const cargo = catalog.filter(({ serviceMode }) => serviceMode === "logistics");

  return (
    <PublicPage>
      <PublicHeading label="The Jaatri fleet" title="A ride for the road ahead." side={<PublicLink href="/book?fresh=true">Get a fare estimate</PublicLink>}>
        Compare passenger and cargo options, then enter your route to see a fare estimate for the ride you choose.
      </PublicHeading>

      <p className={`${styles.sectionNote} mb-6`}>Vehicle illustrations show the category, not the exact model assigned to your trip.{" "}<Link href="/photo-credits" className="underline underline-offset-2">Image credits</Link></p>

      <div className="space-y-12 sm:space-y-18">
        <FleetGroup title="Passenger rides" caption="For quick errands, family rides and longer trips across Assam." variants={passenger} />
        <div>
          <FleetGroup title="Parcel & freight" caption="For furniture, merchant stock and larger loads." variants={cargo} />
        </div>
        <aside className={styles.callout} aria-label="Driver information">
          <div>
            <h2 className={styles.sectionTitle}>Drive with Jaatri.</h2>
            <p className={styles.sectionNote}>Have a passenger or cargo vehicle? See what you need to join as a driver partner.</p>
          </div>
          <PublicLink href="/partner/onboard/vehicle">Get started</PublicLink>
        </aside>
      </div>
    </PublicPage>
  );
}

function FleetGroup({ title, caption, variants }: { title: string; caption: string; variants: VehicleOption[] }) {
  return (
    <section aria-label={title}>
      <div className="mb-4 sm:mb-6">
        <h2 className={styles.sectionTitle}>{title}</h2>
        <p className={styles.sectionNote}>{caption}</p>
      </div>
      <div className={styles.studioGrid}>
        {variants.map((option) => (
          <Link key={option.id} href={`/book?vehicle=${option.id}&fresh=true`} className={styles.card} aria-labelledby={`fleet-${option.id}-name fleet-${option.id}-cta`} aria-describedby={`fleet-${option.id}-capacity fleet-${option.id}-use`}>
            <div className={styles.studioTile}>
              <Image
                src={`/vehicle-art/${option.id}.webp`}
                alt=""
                fill
                sizes="(max-width: 359px) 90vw, (max-width: 789px) 46vw, (max-width: 1250px) 30vw, 390px"
              />
            </div>
            <div className={styles.cardBody}>
              <p className={styles.number} id={`fleet-${option.id}-capacity`}>{capacityLabel(option)}</p>
              <h3 className={`${styles.cardName} ${styles.studioName}`} id={`fleet-${option.id}-name`}>{option.label}</h3>
              <p className={styles.cardDescription} id={`fleet-${option.id}-use`}>{option.tagline}</p>
              <div className={styles.cardMeta}>
                <span id={`fleet-${option.id}-cta`}>See fare</span>
                <ArrowRight size={17} aria-hidden="true" />
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export const metadata = {
  title: "Ride options: cabs, autos, bikes and cargo",
  description: "Explore Jaatri’s passenger and cargo vehicle options, including cabs, autos and bikes, to choose the right one for your trip.",
};
