import BigRows from "@/components/sections/BigRows";
import { homeOffers } from "@/data/home";

export default function Offers() {
  return (
    <section id="services" className="wrap-page page-section">
      <div className="section-head">
        <h2>What your website can do</h2>
      </div>
      <BigRows items={homeOffers} />
    </section>
  );
}
