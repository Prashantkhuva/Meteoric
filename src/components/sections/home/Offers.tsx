import { homeOffers } from "@/data/home";

export default function Offers() {
  return (
    <section id="services" className="wrap-page home-section">
      <div className="home-head">
        <h2>What your website can do</h2>
      </div>
      <ul className="home-rows">
        {homeOffers.map((offer) => (
          <li key={offer.title}>
            <h3>{offer.title}</h3>
            <p>{offer.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
