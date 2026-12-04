import type { PresetAvatarId } from "../domain/game/avatars";
import santa from "../assets/avatars/santa.webp";
import mrs_claus from "../assets/avatars/mrs-claus.webp";
import reindeer from "../assets/avatars/reindeer.webp";
import snowman from "../assets/avatars/snowman.webp";
import elf from "../assets/avatars/elf.webp";
import polar_bear from "../assets/avatars/polar-bear.webp";
import penguin from "../assets/avatars/penguin.webp";
import fox from "../assets/avatars/fox.webp";
import cat from "../assets/avatars/cat.webp";
import dog from "../assets/avatars/dog.webp";
import rabbit from "../assets/avatars/rabbit.webp";
import owl from "../assets/avatars/owl.webp";
import gingerbread from "../assets/avatars/gingerbread.webp";
import tree from "../assets/avatars/tree.webp";
import nutcracker from "../assets/avatars/nutcracker.webp";
import angel from "../assets/avatars/angel.webp";
import robin from "../assets/avatars/robin.webp";
import mouse from "../assets/avatars/mouse.webp";
import hot_chocolate from "../assets/avatars/hot-chocolate.webp";
import star from "../assets/avatars/star.webp";

export const PRESET_AVATAR_IMAGES: Record<PresetAvatarId, string> = {
  santa: santa,
  "mrs-claus": mrs_claus,
  reindeer: reindeer,
  snowman: snowman,
  elf: elf,
  "polar-bear": polar_bear,
  penguin: penguin,
  fox: fox,
  cat: cat,
  dog: dog,
  rabbit: rabbit,
  owl: owl,
  gingerbread: gingerbread,
  tree: tree,
  nutcracker: nutcracker,
  angel: angel,
  robin: robin,
  mouse: mouse,
  "hot-chocolate": hot_chocolate,
  star: star,
};
