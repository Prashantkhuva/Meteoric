import { BookCallButton, EnquiryButton } from "@/components/ui/ContactActions";
import ClientRing from "./ClientRing";

export default function HomeTop() {
  return (
    <section className="home-top">
      <div className="home-top-stage">
        <div className="home-top-copy">
          <h1>A website as solid as your business.</h1>
          <p>
            We design and build websites for manufacturers, hotels and growing
            businesses, so buyers can see what you do and message you.
          </p>
          <div
            className="flex flex-wrap justify-center gap-2.5"
            data-top-actions
          >
            <BookCallButton location="/hero" className="btn-brand btn-large" />
            <EnquiryButton
              location="/hero"
              className="btn-brand btn-large bg-fog text-ink"
            />
          </div>
        </div>
        <ClientRing />
      </div>
    </section>
  );
}
