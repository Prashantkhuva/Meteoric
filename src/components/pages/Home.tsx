import HomeTop from "@/components/sections/home/HomeTop";
import ProjectPanels from "@/components/sections/home/ProjectPanels";
import ProductScene from "@/components/sections/home/ProductScene";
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
      <ProductScene />
      <Statement />
      <Reviews reviews={data.map(mapReviewRow)} />
      <Questions faqs={homeFaqs} />
    </>
  );
}
