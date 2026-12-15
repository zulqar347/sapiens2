import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { Story } from "@/components/story/Story";
import { AgentSection } from "@/components/agent/AgentSection";
import { BuildSpiral } from "@/components/build/BuildSpiral";
import { SmoothScroll } from "@/components/ui/SmoothScroll";
import { MorphEdge } from "@/components/transitions/MorphEdge";
import { Handoff } from "@/components/transitions/Handoff";
import { HeaderTone } from "@/components/transitions/HeaderTone";
import { StackFx } from "@/components/transitions/StackFx";
import { StartBand } from "@/components/StartBand";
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
        {/* 3. …which stays pinned while the white card spiral slides up over it */}
        <BuildSpiral />
        <MorphEdge fill="#fff" behind="var(--paper)" end="bottom bottom" rest={0.42} />
        <StartBand />
      </main>
      {/* 4. Footer */}
      <SiteFooter />
      {/* details of one service, opened from a deck card */}
      <ServiceDetail />
    </>
  );
}
