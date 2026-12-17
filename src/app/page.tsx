import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { Story } from "@/components/story/Story";
import { AgentSection } from "@/components/agent/AgentSection";
import { BuildShowcase } from "@/components/build/BuildShowcase";
import { HowWeWork } from "@/components/build/HowWeWork";
import { SmoothScroll } from "@/components/ui/SmoothScroll";
import { MorphEdge } from "@/components/transitions/MorphEdge";
import { Handoff } from "@/components/transitions/Handoff";
import { HeaderTone } from "@/components/transitions/HeaderTone";
import { StackFx } from "@/components/transitions/StackFx";
import { StartBand } from "@/components/StartBand";
import { Clients } from "@/components/Clients";
import { ServiceDetail } from "@/components/ServiceDetail";

export default function Home() {
  return (
    <>
      <SmoothScroll />
      <HeaderTone />
      <StackFx />
      <SiteHeader />
      <main>
        {/* 1. Hero: the tray story (only the tray shows at first) */}
        <Story />
        {/* 2. Talk to the order agent: the hero stays pinned and recedes while this slides up over it like a card */}
        <AgentSection />
        {/* the closed tray is uncovered, its slabs land in a deck, and a dark iris opens into the "What we build" title… */}
        <Handoff />
        {/* 3. …which stays pinned while the build showcase slides up over it */}
        <BuildShowcase />
        {/* 4. How we work: the steps on the card spiral, sliding up over the last build */}
        <HowWeWork />
        {/* 5. Clients: a strip that scrolls sideways while the page scrolls down */}
        <Clients />
        <MorphEdge fill="#fff" behind="var(--paper)" end="bottom bottom" rest={0.42} />
        <StartBand />
      </main>
      {/* 6. Footer */}
      <SiteFooter />
      {/* details of one service, opened from a deck card */}
      <ServiceDetail />
    </>
  );
}
