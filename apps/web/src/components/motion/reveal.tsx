"use client";

import { motion, type HTMLMotionProps } from "motion/react";

const ease = [0.22, 1, 0.36, 1] as const;

type Props = HTMLMotionProps<"div"> & {
  /** Seconds to wait before starting */
  delay?: number;
  /** How far it travels while appearing, in pixels */
  y?: number;
};

/** Fades and lifts into place when it first scrolls into view. Skips the movement for visitors who prefer reduced motion. */
export function Reveal({ delay = 0, y = 16, ...props }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -80px 0px" }}
      transition={{ duration: 0.6, delay, ease }}
      {...props}
    />
  );
}

/** Fades and lifts in on mount. For app screens: short and quiet. */
export function FadeIn({ delay = 0, y = 6, ...props }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay, ease }}
      {...props}
    />
  );
}

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07 } },
};
const item = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease } },
};

/** Reveals its <StaggerItem> children one after another when scrolled into view. */
export function Stagger(props: HTMLMotionProps<"div">) {
  return (
    <motion.div
      variants={container}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "0px 0px -60px 0px" }}
      {...props}
    />
  );
}

export function StaggerItem(props: HTMLMotionProps<"div">) {
  return <motion.div variants={item} {...props} />;
}
