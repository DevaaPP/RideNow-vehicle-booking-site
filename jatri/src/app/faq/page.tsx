import { ChevronDown } from "lucide-react";
import { PublicHeading, PublicLink, PublicPage } from "@/shared/components/public/PublicPage";
import styles from "@/shared/components/public/public-page.module.css";

const faqs = [
  {
    q: "How do I book a ride on Jaatri?",
    a: "In the trip planner, enter your pickup and destination, then choose a ride type. Review the fare and payment method before requesting your ride.",
  },
  {
    q: "What payment methods are supported?",
    a: "Jaatri supports UPI (Google Pay, PhonePe, Paytm), credit/debit cards, net banking, Cash on Trip completion, and your integrated Jaatri digital wallet.",
  },
  {
    q: "How does Jaatri ensure passenger safety?",
    a: "All driver partners undergo strict background checks, vehicle commercial registration vetting, and valid licensing checks. For immediate help, call 112 directly. Jaatri’s in-app SOS records a safety incident; it does not call emergency services or notify emergency contacts.",
  },
  {
    q: "What is Jaatri's cancellation policy?",
    a: "You may cancel free of charge before a driver partner has commenced moving towards your pickup point. If cancelled after driver arrival or significant en-route movement, a nominal compensation fee goes directly to the driver partner to cover fuel expenditure.",
  },
  {
    q: "How are trip fares calculated?",
    a: "Your quote shows an estimated total for the route and ride type. In checkout, open the fare breakdown to see the charges included in your quote before requesting a ride.",
  },
  {
    q: "How can vehicle owners and drivers partner with Jaatri?",
    a: "Choose Drive with Jaatri. The application lists the vehicle details, documents and bank information you need for each step.",
  },
  {
    q: "What should I do if I forget an item in a Jaatri vehicle?",
    a: "Open your completed ride from Bookings, select View trip, then choose Report a trip issue. You can also report from the completed ride screen. Keep the reference shown after submission.",
  },
  {
    q: "Can I book cargo or logistics vehicles for freight?",
    a: "Yes! Jaatri includes dedicated logistics categories including Cargo Mini (Loading) for goods up to 500 kg and Heavy Freight (Truck) for commercial loads up to 2,000 kg across Assam.",
  },
];

export default function FAQPage() {
  return (
    <PublicPage>
      <PublicHeading label="Help / FAQs" title="Good to know.">
        Answers on booking a ride, paying for it, and driving with Jaatri.
      </PublicHeading>
      <div className={styles.detailLayout}>
        <section className={styles.faqList} aria-label="Common questions">
          {faqs.map(({ q, a }, index) => (
            <details key={q} name="faq" open={index === 0 ? true : undefined} className={styles.faqItem}>
              <summary>{q}<ChevronDown size={19} aria-hidden="true" /></summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
        <aside className={styles.detailPanel} aria-labelledby="faq-help">
          <p className={styles.kicker}>Jaatri Care</p>
          <h2 className={`${styles.sectionTitle} mt-2`} id="faq-help">Still need a hand?</h2>
          <p className={styles.sectionNote}>Our Guwahati desk can help with your booking and account questions.</p>
          <div className={`${styles.calloutActions} mt-3`}>
            <PublicLink href="/contact">Contact support</PublicLink>
            <PublicLink href="/safety" muted>Ride safety</PublicLink>
          </div>
        </aside>
      </div>
    </PublicPage>
  );
}

export const metadata = {
  title: "Ride booking, fares and payment FAQ",
  description: "Find answers to common Jaatri questions about booking a ride, estimated fares, payments, cancellations and support.",
};
