import LandingPage from "./landing-page";
import "./landing.css";

const onboardWa = process.env.NEXT_PUBLIC_ONBOARD_WHATSAPP?.replace(/\D/g, "");
const whatsappPilotHref = onboardWa
  ? `https://wa.me/${onboardWa}?text=${encodeURIComponent("Hi Salonify, I'd like to set up a free 30-day pilot for my salon.")}`
  : "/demo-salon";

export default function Home() {
  return (
    <LandingPage
      whatsappPilotHref={whatsappPilotHref}
      hasWhatsappOnboard={Boolean(onboardWa)}
    />
  );
}
