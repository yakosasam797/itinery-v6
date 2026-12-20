import { PageHeader, Panel } from "@paryatech/ui";
import { journeyPhotos } from "../example-journey-atlas";
import { routePhotoCredits } from "../route-first/photos";
import { CreditList } from "./customer-sections";

const credits = [...new Map([...routePhotoCredits, ...journeyPhotos]
  .filter(({ author }) => author)
  .map((credit) => [credit.src, credit])).values()];

export default function ImageSources() {
  return <main className="cx-image-sources">
    <PageHeader title="Image sources" description="Images may be resized or cropped to fit the itinerary." />
    <Panel aria-label="Image attributions"><CreditList credits={credits} /></Panel>
  </main>;
}
