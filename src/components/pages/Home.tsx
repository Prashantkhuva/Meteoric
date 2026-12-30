import HomeTop from "@/components/sections/home/HomeTop";
import ProjectPanels from "@/components/sections/home/ProjectPanels";
import Offers from "@/components/sections/home/Offers";
import Statement from "@/components/sections/home/Statement";
import Reviews from "@/components/sections/home/Reviews";
import Questions from "@/components/sections/Questions";
import { homeFaqs } from "@/data/faqs";
import { mapReviewRow } from "@/data/testimonials";
import { getApprovedReviews } from "@/lib/actions";

export default async function Home() {
  const { data } = await getApprovedReviews();
  return (
    <>
      <HomeTop />
      <ProjectPanels />
      <Offers />
      <Statement />
      <Reviews reviews={data.slice(0, 3).map(mapReviewRow)} />
      <Questions faqs={homeFaqs} />
    </>
  );
}
