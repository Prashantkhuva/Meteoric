import { BookCallButton, EnquiryButton } from "@/components/ui/ContactActions";

/** The two main actions, side by side. */
export default function ContactButtons({ location }: { location: string }) {
  return (
    <>
      <BookCallButton location={location} className="btn-brand btn-large" />
      <EnquiryButton
        location={location}
        className="btn-brand btn-large is-light"
      />
    </>
  );
}
