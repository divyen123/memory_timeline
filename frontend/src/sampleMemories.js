import lake from "./assets/about/lake.webp";
import graduation from "./assets/about/graduation.webp";
import beach from "./assets/about/beach.webp";
import puppy from "./assets/about/puppy.webp";
import fair from "./assets/about/fair.webp";

// Only these public samples appear on the entry screen, in the intro and on About.
export const sampleMemories = [
  {
    title:"Lake escape", image:lake, alt:"A wooden boat on a mountain lake",
    date:"May 8", year:2021,
    story:"We were the first ones on the water. Dad let me row, even after I took us in a full circle."
  },
  {
    title:"Graduation", image:graduation, alt:"A graduate holding her diploma up in the air",
    date:"June 12", year:2022,
    story:"I heard Mum cheering before they finished reading my name. Somehow I found her in a crowd of thousands."
  },
  {
    title:"Summer nights", favorite:true, image:beach, alt:"Four friends jumping in the surf at sunset",
    date:"July 23", year:2023,
    story:"Ten tries with the self-timer and we finally got all four of us in the air. We stayed until the last bus home."
  },
  {
    title:"Hello, Milo!", image:puppy, alt:"A golden retriever puppy in the grass",
    date:"April 6", year:2024,
    story:"The day we brought Milo home. He spent the whole afternoon following a single butterfly around the garden."
  },
  {
    title:"Fairground lights", image:fair, alt:"A Ferris wheel lit up at dusk",
    date:"September 19", year:2025,
    story:"We could see our apartment from the top of the Ferris wheel. Just one little yellow window above the bakery."
  }
];
