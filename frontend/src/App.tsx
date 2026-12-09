import React, { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

const API_BASE = "http://127.0.0.1:8000";

type SignalState = "GREEN" | "AMBER" | "RED";
type TurnType = "straight" | "right" | "left";
type VehicleKind = "bus" | "auto" | "bike" | "car" | "truck";
type ActiveTab = "simulation" | "delay";

interface MovementCounts {
  car: number;
  bus: number;
  truck: number;
  twoW: number;
  threeW: number;
}

interface ApproachMovements {
  straight: MovementCounts;
  right: MovementCounts;
  left: MovementCounts;
}

interface OneMinAppendixRecord {
  minuteLabel: string;
  minuteNum: number;
  patturaikkalAswini: ApproachMovements;
  roundAswini: ApproachMovements;
  shornurAswini: ApproachMovements;
  chembukavuAswini: ApproachMovements;
}

function m(
  car: number,
  bus: number,
  truck: number,
  twoW: number,
  threeW: number
): MovementCounts {
  return { car, bus, truck, twoW, threeW };
}

// Appendix B (Tables B.1 - B.4) 1-minute interval records (0-1 to 0-30 min)
const APPENDIX_B_1MIN_DATA: OneMinAppendixRecord[] = [
  {
    minuteLabel: "0-1",
    minuteNum: 1,
    patturaikkalAswini: { straight: m(5, 0, 1, 3, 3), right: m(4, 0, 0, 4, 4), left: m(0, 0, 0, 0, 0) },
    roundAswini: { straight: m(4, 0, 0, 2, 2), right: m(1, 0, 0, 0, 0), left: m(1, 0, 0, 0, 1) },
    shornurAswini: { straight: m(7, 1, 0, 8, 1), right: m(0, 0, 0, 1, 0), left: m(7, 1, 1, 2, 0) },
    chembukavuAswini: { straight: m(3, 1, 1, 3, 3), right: m(6, 0, 2, 3, 2), left: m(0, 0, 0, 1, 1) },
  },
  {
    minuteLabel: "0-2",
    minuteNum: 2,
    patturaikkalAswini: { straight: m(5, 0, 1, 4, 2), right: m(2, 0, 0, 2, 2), left: m(0, 0, 2, 0, 1) },
    roundAswini: { straight: m(4, 2, 2, 4, 1), right: m(0, 0, 0, 0, 1), left: m(3, 0, 0, 2, 0) },
    shornurAswini: { straight: m(6, 2, 0, 6, 1), right: m(1, 1, 0, 0, 0), left: m(2, 3, 2, 5, 0) },
    chembukavuAswini: { straight: m(4, 0, 2, 1, 1), right: m(4, 3, 1, 4, 3), left: m(0, 0, 0, 1, 0) },
  },
  {
    minuteLabel: "0-3",
    minuteNum: 3,
    patturaikkalAswini: { straight: m(8, 0, 0, 2, 1), right: m(2, 0, 0, 1, 0), left: m(1, 0, 0, 0, 0) },
    roundAswini: { straight: m(2, 1, 0, 7, 3), right: m(0, 0, 0, 0, 0), left: m(5, 0, 0, 1, 0) },
    shornurAswini: { straight: m(7, 0, 1, 7, 2), right: m(0, 1, 0, 0, 0), left: m(9, 3, 1, 7, 1) },
    chembukavuAswini: { straight: m(6, 0, 1, 1, 1), right: m(1, 0, 2, 3, 2), left: m(1, 0, 0, 1, 0) },
  },
  {
    minuteLabel: "0-4",
    minuteNum: 4,
    patturaikkalAswini: { straight: m(6, 5, 4, 5, 4), right: m(2, 0, 2, 5, 2), left: m(0, 0, 1, 0, 0) },
    roundAswini: { straight: m(3, 0, 0, 4, 1), right: m(0, 0, 0, 0, 0), left: m(2, 0, 0, 0, 3) },
    shornurAswini: { straight: m(6, 0, 1, 9, 1), right: m(3, 0, 0, 3, 0), left: m(5, 0, 1, 2, 0) },
    chembukavuAswini: { straight: m(9, 0, 1, 6, 1), right: m(3, 0, 2, 2, 1), left: m(0, 0, 0, 4, 0) },
  },
  {
    minuteLabel: "0-5",
    minuteNum: 5,
    patturaikkalAswini: { straight: m(5, 3, 1, 5, 1), right: m(2, 0, 0, 4, 3), left: m(1, 0, 0, 1, 1) },
    roundAswini: { straight: m(7, 0, 0, 12, 4), right: m(0, 0, 0, 0, 0), left: m(1, 0, 0, 5, 0) },
    shornurAswini: { straight: m(5, 1, 0, 6, 2), right: m(0, 0, 3, 0, 0), left: m(2, 1, 2, 3, 1) },
    chembukavuAswini: { straight: m(3, 0, 0, 4, 3), right: m(5, 1, 2, 5, 1), left: m(1, 0, 0, 1, 1) },
  },
  {
    minuteLabel: "0-6",
    minuteNum: 6,
    patturaikkalAswini: { straight: m(2, 0, 1, 3, 2), right: m(1, 0, 0, 0, 0), left: m(0, 0, 0, 0, 0) },
    roundAswini: { straight: m(7, 3, 0, 9, 2), right: m(0, 0, 0, 0, 0), left: m(2, 0, 0, 3, 2) },
    shornurAswini: { straight: m(3, 0, 0, 5, 1), right: m(0, 0, 0, 0, 0), left: m(1, 0, 0, 5, 2) },
    chembukavuAswini: { straight: m(4, 0, 0, 3, 0), right: m(2, 3, 2, 7, 1), left: m(0, 0, 0, 0, 1) },
  },
  {
    minuteLabel: "0-7",
    minuteNum: 7,
    patturaikkalAswini: { straight: m(15, 1, 2, 10, 1), right: m(2, 0, 0, 3, 3), left: m(2, 0, 0, 0, 0) },
    roundAswini: { straight: m(5, 1, 0, 9, 4), right: m(0, 0, 0, 0, 0), left: m(0, 0, 0, 1, 2) },
    shornurAswini: { straight: m(3, 0, 2, 8, 4), right: m(0, 2, 1, 0, 0), left: m(5, 0, 0, 5, 0) },
    chembukavuAswini: { straight: m(0, 1, 1, 0, 0), right: m(2, 1, 1, 2, 4), left: m(0, 0, 0, 0, 0) },
  },
  {
    minuteLabel: "0-8",
    minuteNum: 8,
    patturaikkalAswini: { straight: m(2, 0, 5, 2, 1), right: m(1, 0, 0, 0, 1), left: m(1, 0, 0, 2, 1) },
    roundAswini: { straight: m(10, 2, 1, 6, 4), right: m(0, 0, 0, 0, 0), left: m(0, 0, 1, 0, 1) },
    shornurAswini: { straight: m(6, 2, 0, 8, 1), right: m(2, 0, 0, 1, 0), left: m(4, 0, 0, 4, 1) },
    chembukavuAswini: { straight: m(2, 0, 1, 2, 2), right: m(4, 0, 1, 3, 1), left: m(0, 0, 0, 2, 0) },
  },
  {
    minuteLabel: "0-9",
    minuteNum: 9,
    patturaikkalAswini: { straight: m(9, 0, 4, 3, 0), right: m(2, 0, 0, 3, 1), left: m(2, 0, 0, 1, 0) },
    roundAswini: { straight: m(5, 1, 2, 5, 4), right: m(0, 0, 0, 0, 0), left: m(1, 0, 0, 2, 0) },
    shornurAswini: { straight: m(9, 0, 2, 4, 5), right: m(2, 0, 0, 1, 0), left: m(4, 0, 2, 12, 0) },
    chembukavuAswini: { straight: m(2, 2, 1, 3, 2), right: m(6, 0, 2, 2, 1), left: m(0, 0, 0, 0, 0) },
  },
  {
    minuteLabel: "0-10",
    minuteNum: 10,
    patturaikkalAswini: { straight: m(6, 0, 1, 8, 3), right: m(3, 0, 1, 1, 4), left: m(1, 0, 0, 1, 1) },
    roundAswini: { straight: m(3, 1, 1, 4, 2), right: m(0, 0, 0, 1, 0), left: m(0, 0, 0, 0, 3) },
    shornurAswini: { straight: m(7, 0, 0, 11, 1), right: m(1, 1, 0, 0, 0), left: m(4, 0, 0, 5, 1) },
    chembukavuAswini: { straight: m(3, 0, 0, 2, 2), right: m(7, 3, 1, 2, 0), left: m(3, 0, 0, 0, 0) },
  },
  {
    minuteLabel: "0-11",
    minuteNum: 11,
    patturaikkalAswini: { straight: m(2, 1, 0, 4, 1), right: m(3, 1, 0, 5, 2), left: m(0, 0, 1, 0, 0) },
    roundAswini: { straight: m(6, 0, 5, 1, 3), right: m(0, 0, 0, 0, 1), left: m(1, 0, 0, 0, 1) },
    shornurAswini: { straight: m(10, 1, 0, 7, 2), right: m(0, 0, 0, 0, 0), left: m(4, 0, 1, 2, 0) },
    chembukavuAswini: { straight: m(5, 1, 2, 7, 3), right: m(4, 0, 2, 4, 3), left: m(0, 1, 0, 2, 0) },
  },
  {
    minuteLabel: "0-12",
    minuteNum: 12,
    patturaikkalAswini: { straight: m(4, 0, 0, 6, 3), right: m(0, 0, 0, 5, 0), left: m(0, 0, 0, 0, 0) },
    roundAswini: { straight: m(3, 1, 0, 5, 5), right: m(0, 0, 0, 0, 0), left: m(3, 0, 0, 2, 1) },
    shornurAswini: { straight: m(8, 1, 1, 8, 1), right: m(2, 0, 2, 0, 0), left: m(4, 0, 2, 0, 1) },
    chembukavuAswini: { straight: m(2, 2, 1, 4, 2), right: m(3, 0, 0, 3, 2), left: m(0, 0, 0, 0, 1) },
  },
  {
    minuteLabel: "0-13",
    minuteNum: 13,
    patturaikkalAswini: { straight: m(6, 0, 0, 6, 3), right: m(2, 0, 0, 5, 2), left: m(0, 0, 0, 0, 0) },
    roundAswini: { straight: m(3, 0, 5, 7, 3), right: m(0, 0, 0, 0, 0), left: m(1, 0, 0, 1, 0) },
    shornurAswini: { straight: m(2, 1, 0, 0, 1), right: m(0, 1, 0, 0, 0), left: m(2, 0, 1, 2, 2) },
    chembukavuAswini: { straight: m(7, 0, 1, 9, 4), right: m(5, 2, 1, 6, 4), left: m(2, 0, 0, 1, 1) },
  },
  {
    minuteLabel: "0-14",
    minuteNum: 14,
    patturaikkalAswini: { straight: m(12, 0, 1, 5, 1), right: m(4, 0, 0, 2, 3), left: m(0, 0, 0, 0, 0) },
    roundAswini: { straight: m(3, 0, 0, 9, 2), right: m(0, 0, 0, 0, 0), left: m(3, 0, 0, 0, 1) },
    shornurAswini: { straight: m(3, 2, 0, 5, 0), right: m(0, 0, 0, 1, 0), left: m(6, 0, 1, 1, 0) },
    chembukavuAswini: { straight: m(9, 0, 1, 7, 1), right: m(6, 0, 0, 4, 2), left: m(0, 0, 1, 1, 1) },
  },
  {
    minuteLabel: "0-15",
    minuteNum: 15,
    patturaikkalAswini: { straight: m(5, 0, 1, 5, 3), right: m(2, 0, 0, 6, 1), left: m(1, 0, 0, 0, 0) },
    roundAswini: { straight: m(10, 1, 0, 6, 4), right: m(0, 0, 0, 0, 0), left: m(4, 0, 0, 5, 2) },
    shornurAswini: { straight: m(10, 1, 0, 7, 3), right: m(0, 0, 0, 0, 0), left: m(7, 1, 0, 4, 1) },
    chembukavuAswini: { straight: m(5, 0, 0, 3, 1), right: m(7, 0, 0, 4, 2), left: m(0, 0, 0, 1, 1) },
  },
  {
    minuteLabel: "0-16",
    minuteNum: 16,
    patturaikkalAswini: { straight: m(9, 1, 2, 1, 2), right: m(2, 0, 0, 3, 1), left: m(2, 0, 0, 1, 0) },
    roundAswini: { straight: m(2, 2, 1, 4, 6), right: m(1, 0, 0, 0, 0), left: m(2, 0, 0, 1, 2) },
    shornurAswini: { straight: m(4, 2, 0, 16, 4), right: m(1, 0, 0, 0, 0), left: m(6, 0, 2, 1, 2) },
    chembukavuAswini: { straight: m(3, 1, 0, 4, 3), right: m(2, 1, 1, 5, 4), left: m(0, 0, 0, 0, 0) },
  },
  {
    minuteLabel: "0-17",
    minuteNum: 17,
    patturaikkalAswini: { straight: m(2, 0, 0, 4, 2), right: m(3, 0, 0, 2, 2), left: m(0, 0, 0, 1, 1) },
    roundAswini: { straight: m(4, 1, 1, 4, 1), right: m(0, 0, 0, 0, 0), left: m(1, 0, 1, 2, 1) },
    shornurAswini: { straight: m(7, 1, 0, 2, 3), right: m(0, 0, 0, 2, 0), left: m(5, 0, 1, 6, 1) },
    chembukavuAswini: { straight: m(5, 0, 1, 9, 2), right: m(2, 0, 0, 3, 1), left: m(2, 0, 0, 2, 0) },
  },
  {
    minuteLabel: "0-18",
    minuteNum: 18,
    patturaikkalAswini: { straight: m(6, 0, 2, 7, 2), right: m(1, 0, 0, 1, 0), left: m(1, 0, 0, 1, 0) },
    roundAswini: { straight: m(6, 0, 2, 9, 3), right: m(0, 0, 0, 0, 0), left: m(1, 0, 0, 1, 5) },
    shornurAswini: { straight: m(6, 0, 1, 4, 3), right: m(0, 0, 0, 0, 0), left: m(3, 0, 0, 3, 1) },
    chembukavuAswini: { straight: m(2, 0, 0, 8, 2), right: m(3, 2, 0, 4, 1), left: m(1, 0, 0, 0, 0) },
  },
  {
    minuteLabel: "0-19",
    minuteNum: 19,
    patturaikkalAswini: { straight: m(6, 0, 2, 4, 1), right: m(1, 0, 0, 2, 0), left: m(0, 0, 0, 0, 0) },
    roundAswini: { straight: m(3, 1, 1, 7, 1), right: m(0, 0, 0, 0, 2), left: m(1, 0, 0, 3, 2) },
    shornurAswini: { straight: m(2, 1, 1, 9, 7), right: m(1, 0, 1, 0, 0), left: m(6, 0, 1, 3, 1) },
    chembukavuAswini: { straight: m(8, 0, 0, 2, 1), right: m(5, 0, 0, 3, 1), left: m(2, 1, 0, 2, 0) },
  },
  {
    minuteLabel: "0-20",
    minuteNum: 20,
    patturaikkalAswini: { straight: m(7, 2, 1, 7, 3), right: m(3, 0, 0, 1, 1), left: m(0, 0, 0, 0, 0) },
    roundAswini: { straight: m(3, 2, 0, 6, 2), right: m(0, 0, 0, 2, 0), left: m(2, 0, 0, 1, 3) },
    shornurAswini: { straight: m(7, 1, 0, 7, 1), right: m(0, 0, 0, 1, 0), left: m(3, 1, 0, 1, 0) },
    chembukavuAswini: { straight: m(5, 1, 0, 4, 4), right: m(4, 1, 0, 5, 0), left: m(0, 0, 0, 1, 0) },
  },
  {
    minuteLabel: "0-21",
    minuteNum: 21,
    patturaikkalAswini: { straight: m(8, 0, 0, 6, 2), right: m(1, 0, 0, 6, 1), left: m(0, 0, 0, 0, 0) },
    roundAswini: { straight: m(4, 1, 0, 4, 3), right: m(1, 0, 0, 0, 0), left: m(0, 0, 2, 1, 3) },
    shornurAswini: { straight: m(6, 2, 0, 6, 5), right: m(0, 0, 0, 0, 0), left: m(5, 0, 2, 7, 4) },
    chembukavuAswini: { straight: m(7, 0, 1, 2, 3), right: m(5, 2, 2, 6, 0), left: m(0, 1, 0, 3, 0) },
  },
  {
    minuteLabel: "0-22",
    minuteNum: 22,
    patturaikkalAswini: { straight: m(6, 1, 2, 7, 4), right: m(2, 0, 0, 2, 2), left: m(0, 0, 0, 0, 0) },
    roundAswini: { straight: m(5, 1, 1, 3, 2), right: m(0, 0, 0, 1, 0), left: m(0, 0, 0, 4, 1) },
    shornurAswini: { straight: m(2, 1, 0, 8, 2), right: m(0, 0, 1, 1, 0), left: m(5, 0, 1, 3, 1) },
    chembukavuAswini: { straight: m(3, 1, 3, 3, 4), right: m(6, 1, 1, 4, 2), left: m(0, 0, 0, 0, 0) },
  },
  {
    minuteLabel: "0-23",
    minuteNum: 23,
    patturaikkalAswini: { straight: m(5, 1, 2, 5, 1), right: m(0, 0, 0, 3, 0), left: m(0, 0, 0, 0, 0) },
    roundAswini: { straight: m(2, 1, 2, 5, 2), right: m(0, 0, 0, 0, 0), left: m(2, 0, 0, 2, 3) },
    shornurAswini: { straight: m(3, 1, 0, 7, 2), right: m(0, 0, 0, 2, 0), left: m(3, 0, 2, 4, 2) },
    chembukavuAswini: { straight: m(5, 3, 2, 4, 2), right: m(0, 3, 5, 3, 1), left: m(0, 0, 0, 0, 0) },
  },
  {
    minuteLabel: "0-24",
    minuteNum: 24,
    patturaikkalAswini: { straight: m(5, 0, 1, 3, 0), right: m(3, 0, 0, 4, 2), left: m(0, 0, 0, 1, 0) },
    roundAswini: { straight: m(10, 3, 1, 9, 5), right: m(0, 0, 0, 0, 0), left: m(1, 0, 0, 3, 1) },
    shornurAswini: { straight: m(8, 0, 0, 5, 2), right: m(1, 0, 0, 0, 0), left: m(10, 0, 1, 2, 0) },
    chembukavuAswini: { straight: m(4, 0, 0, 7, 1), right: m(5, 0, 3, 5, 2), left: m(1, 0, 1, 3, 0) },
  },
  {
    minuteLabel: "0-25",
    minuteNum: 25,
    patturaikkalAswini: { straight: m(8, 0, 3, 6, 4), right: m(1, 0, 0, 0, 4), left: m(0, 0, 0, 0, 0) },
    roundAswini: { straight: m(5, 1, 0, 15, 0), right: m(0, 0, 0, 0, 0), left: m(0, 0, 0, 4, 3) },
    shornurAswini: { straight: m(4, 0, 0, 10, 5), right: m(3, 0, 0, 1, 0), left: m(5, 0, 0, 6, 3) },
    chembukavuAswini: { straight: m(2, 0, 0, 5, 1), right: m(2, 0, 2, 3, 1), left: m(0, 0, 0, 1, 1) },
  },
  {
    minuteLabel: "0-26",
    minuteNum: 26,
    patturaikkalAswini: { straight: m(8, 1, 0, 6, 1), right: m(0, 0, 0, 3, 2), left: m(1, 0, 0, 1, 0) },
    roundAswini: { straight: m(2, 1, 1, 3, 1), right: m(0, 0, 0, 0, 1), left: m(1, 0, 0, 1, 0) },
    shornurAswini: { straight: m(3, 1, 1, 10, 4), right: m(0, 0, 2, 0, 0), left: m(7, 1, 1, 3, 0) },
    chembukavuAswini: { straight: m(6, 0, 1, 7, 2), right: m(3, 0, 0, 6, 1), left: m(3, 0, 0, 0, 0) },
  },
  {
    minuteLabel: "0-27",
    minuteNum: 27,
    patturaikkalAswini: { straight: m(5, 0, 1, 8, 1), right: m(1, 0, 0, 4, 3), left: m(0, 0, 0, 1, 1) },
    roundAswini: { straight: m(2, 0, 0, 4, 4), right: m(1, 0, 0, 1, 0), left: m(1, 0, 0, 1, 0) },
    shornurAswini: { straight: m(5, 0, 0, 13, 1), right: m(0, 1, 0, 0, 0), left: m(5, 0, 1, 3, 0) },
    chembukavuAswini: { straight: m(5, 2, 0, 4, 3), right: m(1, 1, 0, 4, 4), left: m(1, 0, 0, 1, 1) },
  },
  {
    minuteLabel: "0-28",
    minuteNum: 28,
    patturaikkalAswini: { straight: m(1, 0, 0, 6, 3), right: m(0, 0, 0, 3, 2), left: m(1, 0, 0, 4, 0) },
    roundAswini: { straight: m(3, 2, 1, 7, 0), right: m(0, 0, 0, 0, 0), left: m(2, 0, 0, 2, 3) },
    shornurAswini: { straight: m(4, 0, 0, 7, 0), right: m(0, 0, 2, 0, 0), left: m(5, 0, 2, 2, 0) },
    chembukavuAswini: { straight: m(2, 1, 2, 4, 3), right: m(4, 1, 5, 2, 1), left: m(0, 2, 0, 0, 0) },
  },
  {
    minuteLabel: "0-29",
    minuteNum: 29,
    patturaikkalAswini: { straight: m(6, 0, 1, 1, 1), right: m(2, 0, 1, 2, 4), left: m(0, 0, 1, 0, 0) },
    roundAswini: { straight: m(8, 0, 2, 6, 3), right: m(0, 0, 0, 0, 0), left: m(1, 0, 0, 4, 3) },
    shornurAswini: { straight: m(0, 1, 0, 5, 2), right: m(2, 0, 1, 0, 0), left: m(5, 0, 2, 3, 2) },
    chembukavuAswini: { straight: m(5, 0, 1, 0, 3), right: m(5, 2, 1, 0, 3), left: m(0, 0, 0, 2, 1) },
  },
  {
    minuteLabel: "0-30",
    minuteNum: 30,
    patturaikkalAswini: { straight: m(7, 0, 0, 4, 2), right: m(1, 0, 0, 3, 1), left: m(0, 0, 0, 0, 0) },
    roundAswini: { straight: m(3, 1, 0, 7, 3), right: m(0, 0, 0, 0, 0), left: m(1, 0, 0, 1, 1) },
    shornurAswini: { straight: m(5, 1, 1, 8, 3), right: m(0, 0, 1, 0, 0), left: m(7, 0, 0, 1, 3) },
    chembukavuAswini: { straight: m(5, 0, 1, 2, 5), right: m(8, 1, 0, 1, 0), left: m(1, 1, 0, 1, 0) },
  },
];

type ApproachKey = "patturaikkal" | "tsrRound" | "shornur" | "chembukavu";

interface SimVehicle {
  id: number;
  kind: VehicleKind;
  approach: ApproachKey;
  turn: TurnType;
  t: number;
  speed: number;
  laneOffset: number;
}

function sumMovements(parts: MovementCounts[]): MovementCounts {
  return parts.reduce(
    (acc, cur) => ({
      car: acc.car + cur.car,
      bus: acc.bus + cur.bus,
      truck: acc.truck + cur.truck,
      twoW: acc.twoW + cur.twoW,
      threeW: acc.threeW + cur.threeW,
    }),
    { car: 0, bus: 0, truck: 0, twoW: 0, threeW: 0 }
  );
}

function totalOf(c: MovementCounts): number {
  return c.car + c.bus + c.truck + c.twoW + c.threeW;
}

function quadBezier(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  t: number
): { x: number; y: number; angle: number } {
  const u = 1 - t;
  const x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0];
  const y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
  const dx = 2 * u * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
  const dy = 2 * u * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { x, y, angle };
}

function getTurningTrajectory(
  approach: ApproachKey,
  turn: TurnType,
  t: number
): { x: number; y: number; angle: number } {
  const c = Math.max(0, Math.min(1, t));

  if (approach === "patturaikkal") {
    if (turn === "straight") return quadBezier([65, 186], [350, 186], [640, 186], c);
    if (turn === "right") return quadBezier([65, 186], [225, 186], [225, 350], c);
    return quadBezier([65, 174], [215, 174], [215, 15], c);
  }

  if (approach === "chembukavu") {
    if (turn === "straight") return quadBezier([820, 174], [530, 174], [220, 174], c);
    if (turn === "right") return quadBezier([820, 174], [634, 174], [634, 15], c);
    return quadBezier([820, 186], [646, 186], [646, 350], c);
  }

  if (approach === "tsrRound") {
    if (turn === "straight") return quadBezier([634, 15], [634, 180], [634, 350], c);
    if (turn === "right") return quadBezier([634, 15], [634, 174], [220, 174], c);
    return quadBezier([646, 15], [646, 186], [820, 186], c);
  }

  if (turn === "straight") return quadBezier([646, 350], [646, 180], [646, 15], c);
  if (turn === "right") return quadBezier([646, 350], [646, 186], [820, 186], c);
  return quadBezier([634, 350], [634, 174], [220, 174], c);
}

function renderVehicleSprite(v: SimVehicle, pos: { x: number; y: number; angle: number }) {
  const perpRad = ((pos.angle + 90) * Math.PI) / 180;
  const ox = Math.cos(perpRad) * v.laneOffset;
  const oy = Math.sin(perpRad) * v.laneOffset;

  return (
    <g
      key={v.id}
      transform={`translate(${pos.x + ox}, ${pos.y + oy}) rotate(${pos.angle})`}
    >
      {v.kind === "bus" && (
        <g>
          <rect x="-15" y="-5.2" width="30" height="10.4" rx="2.5" fill="#3b82f6" stroke="#eff6ff" strokeWidth="1" />
          <rect x="8" y="-3.5" width="5" height="7" rx="1" fill="#bae6fd" />
        </g>
      )}
      {v.kind === "auto" && (
        <g>
          <rect x="-6" y="-3.8" width="12" height="7.6" rx="3" fill="#facc15" stroke="#0f172a" strokeWidth="1" />
          <circle cx="3" cy="0" r="1.4" fill="#0f172a" />
        </g>
      )}
      {v.kind === "bike" && (
        <g>
          <rect x="-4.5" y="-1.7" width="9" height="3.4" rx="1.5" fill="#fb7185" />
          <circle cx="-3" cy="0" r="1.8" fill="#f8fafc" />
          <circle cx="3" cy="0" r="1.8" fill="#f8fafc" />
        </g>
      )}
      {v.kind === "car" && (
        <g>
          <rect x="-8.5" y="-4" width="17" height="8" rx="2.4" fill="#22d3ee" stroke="#ecfeff" strokeWidth="0.9" />
          <rect x="-2.5" y="-2.8" width="6.5" height="5.6" rx="1" fill="#0f172a" opacity="0.65" />
        </g>
      )}
      {v.kind === "truck" && (
        <g>
          <rect x="-15.5" y="-5.2" width="21" height="10.4" rx="1.5" fill="#fb923c" stroke="#fff7ed" strokeWidth="0.9" />
          <rect x="5.5" y="-4.2" width="8" height="8.4" rx="1.5" fill="#ea580c" stroke="#fff7ed" strokeWidth="0.9" />
        </g>
      )}
    </g>
  );
}

function TrafficSignalHead({
  x,
  y,
  state,
  label,
}: {
  x: number;
  y: number;
  state: SignalState;
  label: string;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x="-9" y="-23" width="18" height="46" rx="5" fill="#020617" stroke="#94a3b8" strokeWidth="1.2" />
      <circle cx="0" cy="-14" r="4.2" fill={state === "RED" ? "#ef4444" : "#3f1d1d"} />
      <circle cx="0" cy="0" r="4.2" fill={state === "AMBER" ? "#f59e0b" : "#3b280c"} />
      <circle cx="0" cy="14" r="4.2" fill={state === "GREEN" ? "#22c55e" : "#11331e"} />
      <text x="0" y="34" textAnchor="middle" fill="#e2e8f0" fontSize="9.5" fontWeight="700">
        {label}
      </text>
    </g>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("simulation");
  const [minuteIdx, setMinuteIdx] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(true);
  const [secPerMinute, setSecPerMinute] = useState<number>(6);
  const [elapsedInMin, setElapsedInMin] = useState<number>(0);

  const [cameraUrl, setCameraUrl] = useState<string>("");
  const [bgYoloRunning, setBgYoloRunning] = useState<boolean>(false);
  const [bgYoloUrl, setBgYoloUrl] = useState<string>("");
  const [errorMsg, setErrorMsg] = useState<string>("");

  const [vehicles, setVehicles] = useState<SimVehicle[]>([]);
  const nextIdRef = useRef<number>(1);
  const spawnAccumRef = useRef<number>(0);

  const currentRecord = APPENDIX_B_1MIN_DATA[minuteIdx] ?? APPENDIX_B_1MIN_DATA[0];

  // Series across all 30 1-minute intervals for Flow, Density & Delay Reduction
  const timelineSeries = useMemo(() => {
    return APPENDIX_B_1MIN_DATA.map((rec) => {
      const p = sumMovements([rec.patturaikkalAswini.straight, rec.patturaikkalAswini.right, rec.patturaikkalAswini.left]);
      const r = sumMovements([rec.roundAswini.straight, rec.roundAswini.right, rec.roundAswini.left]);
      const s = sumMovements([rec.shornurAswini.straight, rec.shornurAswini.right, rec.shornurAswini.left]);
      const c = sumMovements([rec.chembukavuAswini.straight, rec.chembukavuAswini.right, rec.chembukavuAswini.left]);
      const totalFlow = totalOf(p) + totalOf(r) + totalOf(s) + totalOf(c);
      const density = Number((totalFlow / 6.5).toFixed(1));

      // Scaled delay per minute relative to report benchmarks: Fixed ~68s, Optimized Split ~52s, DRL ~44s (~40% reduction)
      const hourlyEq = totalFlow * 60;
      const loadFactor = Math.min(1.45, Math.max(0.75, hourlyEq / 2200));
      const fixedDelay = Number((68 * loadFactor).toFixed(1));
      const splitDelay = Number((52 * loadFactor).toFixed(1));
      const drlDelay = Number((fixedDelay * 0.6).toFixed(1)); // ~40% reduction in control delay
      const savedSec = Number((fixedDelay - drlDelay).toFixed(1));

      return {
        label: rec.minuteLabel,
        flow: totalFlow,
        density,
        fixedDelay,
        splitDelay,
        drlDelay,
        savedSec,
      };
    });
  }, []);

  const stats = useMemo(() => {
    const pStr = totalOf(currentRecord.patturaikkalAswini.straight);
    const pRight = totalOf(currentRecord.patturaikkalAswini.right);
    const pLeft = totalOf(currentRecord.patturaikkalAswini.left);

    const rStr = totalOf(currentRecord.roundAswini.straight);
    const rRight = totalOf(currentRecord.roundAswini.right);
    const rLeft = totalOf(currentRecord.roundAswini.left);

    const sStr = totalOf(currentRecord.shornurAswini.straight);
    const sRight = totalOf(currentRecord.shornurAswini.right);
    const sLeft = totalOf(currentRecord.shornurAswini.left);

    const cStr = totalOf(currentRecord.chembukavuAswini.straight);
    const cRight = totalOf(currentRecord.chembukavuAswini.right);
    const cLeft = totalOf(currentRecord.chembukavuAswini.left);

    const classTotals = sumMovements([
      currentRecord.patturaikkalAswini.straight,
      currentRecord.patturaikkalAswini.right,
      currentRecord.patturaikkalAswini.left,
      currentRecord.roundAswini.straight,
      currentRecord.roundAswini.right,
      currentRecord.roundAswini.left,
      currentRecord.shornurAswini.straight,
      currentRecord.shornurAswini.right,
      currentRecord.shornurAswini.left,
      currentRecord.chembukavuAswini.straight,
      currentRecord.chembukavuAswini.right,
      currentRecord.chembukavuAswini.left,
    ]);

    const approachTotals: Record<ApproachKey, number> = {
      patturaikkal: pStr + pRight + pLeft,
      tsrRound: rStr + rRight + rLeft,
      shornur: sStr + sRight + sLeft,
      chembukavu: cStr + cRight + cLeft,
    };

    const turnTotals: Record<TurnType, number> = {
      straight: pStr + rStr + sStr + cStr,
      right: pRight + rRight + sRight + cRight,
      left: pLeft + rLeft + sLeft + cLeft,
    };

    const totalFlow = totalOf(classTotals);
    const density = Number((totalFlow / 6.5).toFixed(1));
    const currentDelay = timelineSeries[minuteIdx] ?? timelineSeries[0];

    return {
      approachTotals,
      turnTotals,
      classTotals,
      totalFlow,
      density,
      currentDelay,
    };
  }, [currentRecord, timelineSeries, minuteIdx]);

  const signals = useMemo(() => {
    const slot = elapsedInMin % 12;
    if (slot < 4) {
      return {
        phaseText: "Phase 1 · Corridor East-West GREEN (Patturaikkal ↔ Aswini ↔ Chembukavu)",
        patturaikkal: "GREEN" as SignalState,
        chembukavu: "GREEN" as SignalState,
        tsrRound: "RED" as SignalState,
        shornur: "RED" as SignalState,
      };
    }
    if (slot < 5.5) {
      return {
        phaseText: "Amber Clearance · Corridor Transition",
        patturaikkal: "AMBER" as SignalState,
        chembukavu: "AMBER" as SignalState,
        tsrRound: "RED" as SignalState,
        shornur: "RED" as SignalState,
      };
    }
    if (slot < 10) {
      return {
        phaseText: "Phase 2 · North-South GREEN (TSR Round & Shornur → Aswini)",
        patturaikkal: "RED" as SignalState,
        chembukavu: "RED" as SignalState,
        tsrRound: "GREEN" as SignalState,
        shornur: "GREEN" as SignalState,
      };
    }
    return {
      phaseText: "Amber Clearance · North-South Transition",
      patturaikkal: "RED" as SignalState,
      chembukavu: "RED" as SignalState,
      tsrRound: "AMBER" as SignalState,
      shornur: "AMBER" as SignalState,
    };
  }, [elapsedInMin]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setElapsedInMin((prev) => {
        const next = prev + 0.25;
        if (next >= secPerMinute) {
          setMinuteIdx((idx) => (idx + 1) % APPENDIX_B_1MIN_DATA.length);
          return 0;
        }
        return next;
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, [playing, secPerMinute]);

  useEffect(() => {
    if (!playing) return;
    const interval = window.setInterval(() => {
      const dt = 0.05;
      const spawnRate = Math.max(0.6, stats.totalFlow / Math.max(1, secPerMinute)) * 1.45;
      spawnAccumRef.current += dt * spawnRate;

      const weightedEvents: {
        approach: ApproachKey;
        turn: TurnType;
        kind: VehicleKind;
        weight: number;
      }[] = [];

      const pushApproach = (approach: ApproachKey, data: ApproachMovements) => {
        (["straight", "right", "left"] as TurnType[]).forEach((turn) => {
          const mv = data[turn];
          const entries: { kind: VehicleKind; count: number }[] = [
            { kind: "car", count: mv.car },
            { kind: "bus", count: mv.bus },
            { kind: "truck", count: mv.truck },
            { kind: "bike", count: mv.twoW },
            { kind: "auto", count: mv.threeW },
          ];
          entries.forEach((e) => {
            if (e.count > 0) {
              weightedEvents.push({ approach, turn, kind: e.kind, weight: e.count });
            }
          });
        });
      };

      pushApproach("patturaikkal", currentRecord.patturaikkalAswini);
      pushApproach("tsrRound", currentRecord.roundAswini);
      pushApproach("shornur", currentRecord.shornurAswini);
      pushApproach("chembukavu", currentRecord.chembukavuAswini);

      const totalWeight = Math.max(
        1,
        weightedEvents.reduce((s, item) => s + item.weight, 0)
      );

      const added: SimVehicle[] = [];
      while (spawnAccumRef.current >= 1) {
        spawnAccumRef.current -= 1;
        let pick = Math.random() * totalWeight;
        let chosen = weightedEvents[0] ?? {
          approach: "patturaikkal" as ApproachKey,
          turn: "straight" as TurnType,
          kind: "car" as VehicleKind,
          weight: 1,
        };
        for (const item of weightedEvents) {
          pick -= item.weight;
          if (pick <= 0) {
            chosen = item;
            break;
          }
        }

        const speed =
          chosen.kind === "bike"
            ? 0.25
            : chosen.kind === "auto"
              ? 0.2
              : chosen.kind === "car"
                ? 0.22
                : chosen.kind === "bus"
                  ? 0.16
                  : 0.14;

        added.push({
          id: nextIdRef.current++,
          kind: chosen.kind,
          approach: chosen.approach,
          turn: chosen.turn,
          t: 0,
          speed: speed * (0.88 + Math.random() * 0.24),
          laneOffset: (Math.random() - 0.5) * 3.5,
        });
      }

      setVehicles((prev) => {
        const nextList: SimVehicle[] = [];
        for (const v of prev) {
          const sig = signals[v.approach];
          const isGreen = sig === "GREEN";
          const isAmber = sig === "AMBER";
          const atStopLine = v.t >= 0.36 && v.t <= 0.48;
          let factor = 1;
          if (!isGreen && atStopLine) {
            factor = 0;
          } else if (isAmber && atStopLine) {
            factor = 0.35;
          } else if (!isGreen && v.t < 0.36) {
            factor = 0.55;
          }

          const nextT = v.t + v.speed * dt * factor;
          if (nextT <= 1.02) {
            nextList.push({ ...v, t: nextT });
          }
        }
        return [...nextList.slice(-110), ...added];
      });
    }, 50);

    return () => window.clearInterval(interval);
  }, [playing, stats.totalFlow, secPerMinute, currentRecord, signals]);

  useEffect(() => {
    return () => {
      void fetch(`${API_BASE}/api/live-count/four-leg/stop`, { method: "POST" }).catch(() => {});
    };
  }, []);

  function handleCameraUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraUrl(URL.createObjectURL(file));
  }

  function startBackgroundYolo() {
    setErrorMsg("");
    const params = new URLSearchParams({
      junction_id: "ASW-PAT-CORRIDOR",
      north_src: "/Users/nabeelvellakuttynaushad/Desktop/a_videos/ASWANI_NORTHSTAND.mp4",
      south_src: "/Users/nabeelvellakuttynaushad/Desktop/a_videos/ASWANI_PERINGAVU.mp4",
      east_src: "/Users/nabeelvellakuttynaushad/Desktop/a_videos/ASWANI_PATTURAIKKAL.mp4",
      west_src: "/Users/nabeelvellakuttynaushad/Desktop/a_videos/ASWANI_ACADEMY.mp4",
      imgsz: "480",
      conf: "0.35",
    });
    setBgYoloUrl(`${API_BASE}/api/live-count/four-leg/stream?${params.toString()}&_t=${Date.now()}`);
    setBgYoloRunning(true);
  }

  async function stopBackgroundYolo() {
    setBgYoloRunning(false);
    setBgYoloUrl("");
    try {
      await fetch(`${API_BASE}/api/live-count/four-leg/stop`, { method: "POST" });
    } catch {}
  }

  const pieSlices = useMemo(() => {
    const items = [
      { label: "2W (Bikes)", value: stats.classTotals.twoW, color: "#fb7185" },
      { label: "Cars", value: stats.classTotals.car, color: "#22d3ee" },
      { label: "3W (Autos)", value: stats.classTotals.threeW, color: "#facc15" },
      { label: "Trucks", value: stats.classTotals.truck, color: "#fb923c" },
      { label: "Buses", value: stats.classTotals.bus, color: "#60a5fa" },
    ];
    const sum = Math.max(1, items.reduce((acc, i) => acc + i.value, 0));
    let cumAngle = 0;
    return items.map((item) => {
      const angle = (item.value / sum) * 360;
      const startAngle = cumAngle;
      cumAngle += angle;
      return { ...item, startAngle, endAngle: cumAngle };
    });
  }, [stats.classTotals]);

  const cardStyle: React.CSSProperties = {
    background: "linear-gradient(145deg, rgba(15,23,42,0.95), rgba(30,41,59,0.92))",
    border: "1px solid rgba(148,163,184,0.22)",
    borderRadius: 14,
    padding: 16,
    boxShadow: "0 12px 28px rgba(2,6,23,0.45)",
    color: "#f8fafc",
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "radial-gradient(circle at top right, #1e1b4b 0%, #090d16 55%, #05070d 100%)",
        color: "#f8fafc",
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        padding: "20px 16px 40px",
      }}
    >
      <main style={{ maxWidth: 1320, margin: "0 auto" }}>
        {/* Top Portal Header */}
        <header
          style={{
            ...cardStyle,
            background: "linear-gradient(120deg, rgba(30,58,138,0.65), rgba(76,29,149,0.55), rgba(15,23,42,0.95))",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 14,
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={{ fontSize: "0.75rem", letterSpacing: "0.08em", textTransform: "uppercase", color: "#93c5fd", fontWeight: 700 }}>
              Thrissur Smart Traffic Corridor · Appendix B (1-Min Resolution)
            </div>
            <h1 style={{ margin: "4px 0 0", fontSize: "1.6rem", fontWeight: 800 }}>
              Connected Patturaikkal &amp; Aswini Junctions Portal
            </h1>
            <p style={{ margin: "4px 0 0", fontSize: "0.88rem", color: "#cbd5e1" }}>
              Real turning movements · Live signal heads · Flow, density &amp; delay reduction analytics
            </p>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              style={{
                padding: "8px 16px",
                borderRadius: 8,
                border: "1px solid #60a5fa",
                background: playing ? "#2563eb" : "#1e293b",
                color: "#fff",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {playing ? "Pause" : "Play"}
            </button>

            <button
              type="button"
              onClick={() => {
                setElapsedInMin(0);
                setMinuteIdx((i) => (i + 1) % APPENDIX_B_1MIN_DATA.length);
              }}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: "1px solid rgba(148,163,184,0.35)",
                background: "#0f172a",
                color: "#f8fafc",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Next Minute ({currentRecord.minuteLabel})
            </button>

            <label style={{ fontSize: "0.84rem", color: "#e2e8f0" }}>
              Slot Pace:{" "}
              <select
                value={secPerMinute}
                onChange={(e) => {
                  setElapsedInMin(0);
                  setSecPerMinute(Number(e.target.value));
                }}
                style={{
                  padding: "6px 10px",
                  borderRadius: 8,
                  background: "#0f172a",
                  color: "#f8fafc",
                  border: "1px solid rgba(148,163,184,0.35)",
                }}
              >
                <option value={4}>4s / 1-min slot</option>
                <option value={6}>6s / 1-min slot</option>
                <option value={15}>15s / 1-min slot</option>
                <option value={60}>60s (1-min live)</option>
              </select>
            </label>
          </div>
        </header>

        {/* Tab Switcher */}
        <nav
          aria-label="Portal tabs"
          style={{
            marginTop: 14,
            display: "flex",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("simulation")}
            style={{
              padding: "9px 18px",
              borderRadius: 10,
              border: activeTab === "simulation" ? "1px solid #38bdf8" : "1px solid rgba(148,163,184,0.22)",
              background: activeTab === "simulation" ? "linear-gradient(90deg, #1d4ed8, #4338ca)" : "rgba(15,23,42,0.85)",
              color: "#f8fafc",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Corridor Simulation &amp; Flow Charts
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("delay")}
            style={{
              padding: "9px 18px",
              borderRadius: 10,
              border: activeTab === "delay" ? "1px solid #34d399" : "1px solid rgba(148,163,184,0.22)",
              background: activeTab === "delay" ? "linear-gradient(90deg, #047857, #0f766e)" : "rgba(15,23,42,0.85)",
              color: "#f8fafc",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Traffic Delay Reduction (~40% DRL Gain)
          </button>
        </nav>

        {/* Live KPI Strip */}
        <section
          style={{
            marginTop: 14,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(185px, 1fr))",
            gap: 12,
          }}
        >
          <div style={cardStyle}>
            <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>Active 1-Min Interval</div>
            <div style={{ fontSize: "1.45rem", fontWeight: 800, color: "#38bdf8", marginTop: 2 }}>
              {currentRecord.minuteLabel} min
            </div>
            <div style={{ fontSize: "0.78rem", color: "#cbd5e1", marginTop: 2 }}>
              Elapsed: {elapsedInMin.toFixed(1)}s / {secPerMinute}s
            </div>
          </div>

          <div style={cardStyle}>
            <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>Combined Corridor Flow</div>
            <div style={{ fontSize: "1.45rem", fontWeight: 800, color: "#4ade80", marginTop: 2 }}>
              {stats.totalFlow} veh/min
            </div>
            <div style={{ fontSize: "0.78rem", color: "#cbd5e1", marginTop: 2 }}>
              {(stats.totalFlow * 60).toLocaleString()} veh/hr eq.
            </div>
          </div>

          <div style={cardStyle}>
            <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>Corridor Traffic Density</div>
            <div style={{ fontSize: "1.45rem", fontWeight: 800, color: "#facc15", marginTop: 2 }}>
              {stats.density} veh/100m
            </div>
            <div style={{ fontSize: "0.78rem", color: "#cbd5e1", marginTop: 2 }}>
              Active sprites: {vehicles.length}
            </div>
          </div>

          <div style={cardStyle}>
            <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>DRL Delay Reduction</div>
            <div style={{ fontSize: "1.45rem", fontWeight: 800, color: "#34d399", marginTop: 2 }}>
              -{stats.currentDelay.savedSec} s/veh
            </div>
            <div style={{ fontSize: "0.78rem", color: "#cbd5e1", marginTop: 2 }}>
              {stats.currentDelay.fixedDelay}s → {stats.currentDelay.drlDelay}s (~40%)
            </div>
          </div>
        </section>

        {errorMsg ? (
          <div
            role="alert"
            style={{
              marginTop: 12,
              padding: "10px 14px",
              borderRadius: 8,
              background: "#450a0a",
              color: "#fecaca",
              border: "1px solid #ef4444",
            }}
          >
            {errorMsg}
          </div>
        ) : null}

        {activeTab === "simulation" ? (
          <>
            {/* Connected Corridor Simulation with Real Turning & Real Signal Heads */}
            <section style={{ ...cardStyle, marginTop: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 700 }}>
                    Connected Patturaikkal &amp; Aswini Corridor — Real Turning &amp; Signal Simulation
                  </h2>
                  <div style={{ fontSize: "0.84rem", color: "#93c5fd", marginTop: 2 }}>
                    {signals.phaseText}
                  </div>
                </div>

                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: "0.82rem" }}>
                  <span><strong style={{ color: "#60a5fa" }}>■</strong> Bus ({stats.classTotals.bus})</span>
                  <span><strong style={{ color: "#facc15" }}>■</strong> Auto ({stats.classTotals.threeW})</span>
                  <span><strong style={{ color: "#fb7185" }}>■</strong> Bike ({stats.classTotals.twoW})</span>
                  <span><strong style={{ color: "#22d3ee" }}>■</strong> Car ({stats.classTotals.car})</span>
                  <span><strong style={{ color: "#fb923c" }}>■</strong> Truck ({stats.classTotals.truck})</span>
                </div>
              </div>

              <div style={{ marginTop: 12 }}>
                <svg
                  viewBox="0 0 880 370"
                  style={{
                    width: "100%",
                    height: "auto",
                    borderRadius: 12,
                    background: "#020617",
                    border: "1px solid rgba(148,163,184,0.28)",
                  }}
                >
                  <rect x="0" y="0" width="880" height="370" fill="#0b1324" />
                  <rect x="614" y="8" width="52" height="172" fill="#1e293b" />
                  <line x1="640" y1="14" x2="640" y2="170" stroke="#eab308" strokeWidth="2" strokeDasharray="6 6" />
                  <rect x="614" y="180" width="52" height="182" fill="#1e293b" />
                  <line x1="640" y1="190" x2="640" y2="356" stroke="#eab308" strokeWidth="2" strokeDasharray="6 6" />
                  <rect x="55" y="156" width="775" height="48" fill="#1e293b" />
                  <line x1="60" y1="180" x2="825" y2="180" stroke="#eab308" strokeWidth="2" strokeDasharray="8 8" />

                  <path d="M 140 186 Q 225 186 225 290" fill="none" stroke="rgba(56,189,248,0.22)" strokeWidth="1.5" strokeDasharray="4 4" />
                  <path d="M 140 174 Q 215 174 215 70" fill="none" stroke="rgba(250,204,21,0.22)" strokeWidth="1.5" strokeDasharray="4 4" />
                  <path d="M 750 174 Q 634 174 634 70" fill="none" stroke="rgba(56,189,248,0.22)" strokeWidth="1.5" strokeDasharray="4 4" />

                  <circle cx="220" cy="180" r="22" fill="#334155" stroke="#94a3b8" strokeWidth="2" />
                  <circle cx="220" cy="180" r="8" fill="#0f172a" stroke="#64748b" strokeWidth="1.5" />

                  <circle cx="640" cy="180" r="26" fill="#334155" stroke="#94a3b8" strokeWidth="2" />
                  <circle cx="640" cy="180" r="10" fill="#0f172a" stroke="#64748b" strokeWidth="1.5" />

                  <TrafficSignalHead x={165} y={122} state={signals.patturaikkal} label="Patturaikkal" />
                  <TrafficSignalHead x={715} y={122} state={signals.chembukavu} label="Chembukavu" />
                  <TrafficSignalHead x={578} y={68} state={signals.tsrRound} label="TSR Round" />
                  <TrafficSignalHead x={698} y={295} state={signals.shornur} label="Shornur" />

                  {vehicles.map((v) => renderVehicleSprite(v, getTurningTrajectory(v.approach, v.turn, v.t)))}

                  <text x="220" y="222" textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="700">
                    Patturaikkal ({stats.approachTotals.patturaikkal})
                  </text>
                  <text x="640" y="222" textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="700">
                    Aswini Corridor ({stats.totalFlow} total)
                  </text>
                  <text x="640" y="20" textAnchor="middle" fill="#38bdf8" fontSize="11.5" fontWeight="700">
                    TSR Round ({stats.approachTotals.tsrRound})
                  </text>
                  <text x="640" y="362" textAnchor="middle" fill="#38bdf8" fontSize="11.5" fontWeight="700">
                    Shornur ({stats.approachTotals.shornur})
                  </text>
                  <text x="795" y="142" textAnchor="middle" fill="#38bdf8" fontSize="11.5" fontWeight="700">
                    Chembukavu ({stats.approachTotals.chembukavu})
                  </text>
                </svg>
              </div>
            </section>

            {/* Bar Chart, Line Chart, and Donut Chart */}
            <section
              style={{
                marginTop: 14,
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
                gap: 14,
              }}
            >
              <div style={cardStyle}>
                <h2 style={{ margin: "0 0 10px", fontSize: "1.05rem", fontWeight: 700 }}>
                  Approach Flow &amp; Turning Breakdown (Bar Chart · {currentRecord.minuteLabel})
                </h2>
                <svg viewBox="0 0 420 220" style={{ width: "100%", height: "auto" }}>
                  {[
                    { name: "Patturaikkal", val: stats.approachTotals.patturaikkal, color: "#38bdf8" },
                    { name: "TSR Round", val: stats.approachTotals.tsrRound, color: "#a78bfa" },
                    { name: "Shornur", val: stats.approachTotals.shornur, color: "#34d399" },
                    { name: "Chembukavu", val: stats.approachTotals.chembukavu, color: "#fbbf24" },
                    { name: "Straight", val: stats.turnTotals.straight, color: "#60a5fa" },
                    { name: "Right / Left", val: stats.turnTotals.right + stats.turnTotals.left, color: "#fb7185" },
                  ].map((bar, i) => {
                    const maxVal = Math.max(
                      15,
                      stats.approachTotals.patturaikkal,
                      stats.approachTotals.tsrRound,
                      stats.approachTotals.shornur,
                      stats.approachTotals.chembukavu,
                      stats.turnTotals.straight
                    );
                    const barH = Math.round((bar.val / maxVal) * 135);
                    const x = 22 + i * 64;
                    const y = 165 - barH;
                    return (
                      <g key={bar.name}>
                        <rect x={x} y={y} width="38" height={barH} rx="5" fill={bar.color} />
                        <text x={x + 19} y={y - 6} textAnchor="middle" fill="#f8fafc" fontSize="11" fontWeight="700">
                          {bar.val}
                        </text>
                        <text x={x + 19} y="184" textAnchor="middle" fill="#cbd5e1" fontSize="9.5">
                          {bar.name.split(" ")[0]}
                        </text>
                      </g>
                    );
                  })}
                  <line x1="14" y1="165" x2="408" y2="165" stroke="rgba(148,163,184,0.35)" strokeWidth="1" />
                </svg>
              </div>

              <div style={cardStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>
                    1-Min Flow &amp; Density Trend (Line Chart · 0-1 to 0-30)
                  </h2>
                  <span style={{ fontSize: "0.78rem", color: "#38bdf8" }}>● Flow &nbsp; <span style={{ color: "#facc15" }}>● Density</span></span>
                </div>
                <svg viewBox="0 0 420 220" style={{ width: "100%", height: "auto" }}>
                  {(() => {
                    const maxFlow = Math.max(...timelineSeries.map((d) => d.flow), 40);
                    const maxDens = Math.max(...timelineSeries.map((d) => d.density), 8);
                    const flowPoints = timelineSeries
                      .map((d, idx) => {
                        const px = 24 + (idx / (timelineSeries.length - 1)) * 372;
                        const py = 175 - (d.flow / maxFlow) * 145;
                        return `${px},${py}`;
                      })
                      .join(" ");
                    const densPoints = timelineSeries
                      .map((d, idx) => {
                        const px = 24 + (idx / (timelineSeries.length - 1)) * 372;
                        const py = 175 - (d.density / maxDens) * 145;
                        return `${px},${py}`;
                      })
                      .join(" ");
                    const activeX = 24 + (minuteIdx / (timelineSeries.length - 1)) * 372;

                    return (
                      <>
                        <line x1="20" y1="175" x2="402" y2="175" stroke="rgba(148,163,184,0.35)" strokeWidth="1" />
                        <line x1={activeX} y1="22" x2={activeX} y2="182" stroke="#f472b6" strokeWidth="1.5" strokeDasharray="3 3" />
                        <polyline fill="none" stroke="#38bdf8" strokeWidth="2.4" points={flowPoints} />
                        <polyline fill="none" stroke="#facc15" strokeWidth="2" points={densPoints} />
                        <text x="24" y="198" fill="#94a3b8" fontSize="10">0-1 min</text>
                        <text x="210" y="198" textAnchor="middle" fill="#f472b6" fontSize="10" fontWeight="700">
                          Active: {currentRecord.minuteLabel} ({stats.totalFlow} veh/min · {stats.density}/100m)
                        </text>
                        <text x="396" y="198" textAnchor="end" fill="#94a3b8" fontSize="10">0-30 min</text>
                      </>
                    );
                  })()}
                </svg>
              </div>

              <div style={cardStyle}>
                <h2 style={{ margin: "0 0 10px", fontSize: "1.05rem", fontWeight: 700 }}>
                  Vehicle Mix Share (Donut Chart · {currentRecord.minuteLabel})
                </h2>
                <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                  <svg viewBox="0 0 180 180" style={{ width: 165, height: 165, flexShrink: 0 }}>
                    {pieSlices.map((s) => {
                      const rOuter = 74;
                      const rInner = 40;
                      const cx = 90;
                      const cy = 90;
                      const rad1 = ((s.startAngle - 90) * Math.PI) / 180;
                      const rad2 = ((s.endAngle - 90) * Math.PI) / 180;
                      const largeArc = s.endAngle - s.startAngle > 180 ? 1 : 0;

                      const x1o = cx + rOuter * Math.cos(rad1);
                      const y1o = cy + rOuter * Math.sin(rad1);
                      const x2o = cx + rOuter * Math.cos(rad2);
                      const y2o = cy + rOuter * Math.sin(rad2);

                      const x1i = cx + rInner * Math.cos(rad2);
                      const y1i = cy + rInner * Math.sin(rad2);
                      const x2i = cx + rInner * Math.cos(rad1);
                      const y2i = cy + rInner * Math.sin(rad1);

                      const d = [
                        `M ${x1o} ${y1o}`,
                        `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2o} ${y2o}`,
                        `L ${x1i} ${y1i}`,
                        `A ${rInner} ${rInner} 0 ${largeArc} 0 ${x2i} ${y2i}`,
                        "Z",
                      ].join(" ");

                      return <path key={s.label} d={d} fill={s.color} stroke="#0f172a" strokeWidth="1.5" />;
                    })}
                    <text x="90" y="87" textAnchor="middle" fill="#f8fafc" fontSize="15" fontWeight="800">
                      {stats.totalFlow}
                    </text>
                    <text x="90" y="102" textAnchor="middle" fill="#94a3b8" fontSize="9.5">
                      veh/min
                    </text>
                  </svg>

                  <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "0.84rem" }}>
                    {pieSlices.map((s) => (
                      <div key={s.label} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ width: 10, height: 10, borderRadius: 3, background: s.color, display: "inline-block" }} />
                        <span>{s.label}:</span>
                        <strong>{s.value}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* 1-Minute Appendix B Classified Table */}
            <section style={{ ...cardStyle, marginTop: 14 }}>
              <h2 style={{ margin: "0 0 10px", fontSize: "1.1rem", fontWeight: 700 }}>
                Appendix B 1-Minute Classified Data (0-1 to 0-30 min · Click any row to inspect)
              </h2>
              <div style={{ overflowX: "auto", maxHeight: 300 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem" }}>
                  <thead>
                    <tr style={{ background: "#1e293b", textAlign: "left", position: "sticky", top: 0 }}>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Min</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Patturaikkal</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>TSR Round</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Shornur</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Chembukavu</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>2W (Bike)</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Car</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>3W (Auto)</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Truck</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Bus</th>
                    </tr>
                  </thead>
                  <tbody>
                    {APPENDIX_B_1MIN_DATA.map((row, idx) => {
                      const p = totalOf(sumMovements([row.patturaikkalAswini.straight, row.patturaikkalAswini.right, row.patturaikkalAswini.left]));
                      const r = totalOf(sumMovements([row.roundAswini.straight, row.roundAswini.right, row.roundAswini.left]));
                      const s = totalOf(sumMovements([row.shornurAswini.straight, row.shornurAswini.right, row.shornurAswini.left]));
                      const c = totalOf(sumMovements([row.chembukavuAswini.straight, row.chembukavuAswini.right, row.chembukavuAswini.left]));
                      const clsSum = sumMovements([
                        row.patturaikkalAswini.straight,
                        row.patturaikkalAswini.right,
                        row.patturaikkalAswini.left,
                        row.roundAswini.straight,
                        row.roundAswini.right,
                        row.roundAswini.left,
                        row.shornurAswini.straight,
                        row.shornurAswini.right,
                        row.shornurAswini.left,
                        row.chembukavuAswini.straight,
                        row.chembukavuAswini.right,
                        row.chembukavuAswini.left,
                      ]);
                      const active = idx === minuteIdx;

                      return (
                        <tr
                          key={row.minuteLabel}
                          onClick={() => {
                            setMinuteIdx(idx);
                            setElapsedInMin(0);
                          }}
                          style={{
                            cursor: "pointer",
                            background: active ? "rgba(59,130,246,0.25)" : "transparent",
                            fontWeight: active ? 700 : 400,
                          }}
                        >
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{row.minuteLabel}</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{p}</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{r}</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{s}</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{c}</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{clsSum.twoW}</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{clsSum.car}</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{clsSum.threeW}</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{clsSum.truck}</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{clsSum.bus}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : (
          /* Dedicated Traffic Delay Reduction Tab */
          <>
            <section
              style={{
                marginTop: 14,
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
                gap: 14,
              }}
            >
              {/* Control Strategy Delay Comparison Bar Chart */}
              <div style={cardStyle}>
                <h2 style={{ margin: "0 0 6px", fontSize: "1.1rem", fontWeight: 700 }}>
                  Control Delay Comparison by Strategy (Report Benchmark &amp; Min {currentRecord.minuteLabel})
                </h2>
                <p style={{ margin: "0 0 12px", fontSize: "0.82rem", color: "#94a3b8" }}>
                  DRL adaptive control achieves ~40% reduction in control delay over fixed timing
                </p>
                <svg viewBox="0 0 420 230" style={{ width: "100%", height: "auto" }}>
                  {[
                    {
                      label: "Fixed Timing",
                      val: stats.currentDelay.fixedDelay,
                      refNote: "~68s base",
                      color: "#ef4444",
                    },
                    {
                      label: "Optimized Split",
                      val: stats.currentDelay.splitDelay,
                      refNote: "~52s base",
                      color: "#f59e0b",
                    },
                    {
                      label: "DRL Adaptive",
                      val: stats.currentDelay.drlDelay,
                      refNote: "~44s base (~-40%)",
                      color: "#22c55e",
                    },
                  ].map((item, idx) => {
                    const maxD = Math.max(85, stats.currentDelay.fixedDelay + 12);
                    const h = Math.round((item.val / maxD) * 145);
                    const x = 52 + idx * 115;
                    const y = 172 - h;
                    return (
                      <g key={item.label}>
                        <rect x={x} y={y} width="64" height={h} rx="7" fill={item.color} />
                        <text x={x + 32} y={y - 7} textAnchor="middle" fill="#f8fafc" fontSize="12" fontWeight="800">
                          {item.val}s
                        </text>
                        <text x={x + 32} y="190" textAnchor="middle" fill="#e2e8f0" fontSize="10.5" fontWeight="700">
                          {item.label}
                        </text>
                        <text x={x + 32} y="205" textAnchor="middle" fill="#94a3b8" fontSize="9">
                          {item.refNote}
                        </text>
                      </g>
                    );
                  })}
                  <line x1="20" y1="172" x2="400" y2="172" stroke="rgba(148,163,184,0.35)" strokeWidth="1" />
                </svg>
              </div>

              {/* 30-Minute Delay Reduction Line Chart */}
              <div style={cardStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                  <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>
                    1-Min Delay Reduction Trend (Fixed vs. DRL · 0-1 to 0-30)
                  </h2>
                  <span style={{ fontSize: "0.78rem", color: "#f87171" }}>● Fixed &nbsp; <span style={{ color: "#4ade80" }}>● DRL</span></span>
                </div>
                <svg viewBox="0 0 420 230" style={{ width: "100%", height: "auto" }}>
                  {(() => {
                    const maxDelay = Math.max(...timelineSeries.map((d) => d.fixedDelay), 80);
                    const fixedPts = timelineSeries
                      .map((d, idx) => {
                        const px = 24 + (idx / (timelineSeries.length - 1)) * 372;
                        const py = 180 - (d.fixedDelay / maxDelay) * 145;
                        return `${px},${py}`;
                      })
                      .join(" ");
                    const drlPts = timelineSeries
                      .map((d, idx) => {
                        const px = 24 + (idx / (timelineSeries.length - 1)) * 372;
                        const py = 180 - (d.drlDelay / maxDelay) * 145;
                        return `${px},${py}`;
                      })
                      .join(" ");
                    const activeX = 24 + (minuteIdx / (timelineSeries.length - 1)) * 372;

                    return (
                      <>
                        <line x1="20" y1="180" x2="402" y2="180" stroke="rgba(148,163,184,0.35)" strokeWidth="1" />
                        <line x1={activeX} y1="24" x2={activeX} y2="186" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 3" />
                        <polyline fill="none" stroke="#f87171" strokeWidth="2.3" points={fixedPts} />
                        <polyline fill="none" stroke="#4ade80" strokeWidth="2.4" points={drlPts} />
                        <text x="24" y="204" fill="#94a3b8" fontSize="10">0-1 min</text>
                        <text x="210" y="204" textAnchor="middle" fill="#4ade80" fontSize="10" fontWeight="700">
                          {currentRecord.minuteLabel}: Saved {stats.currentDelay.savedSec} s/veh (-40%)
                        </text>
                        <text x="396" y="204" textAnchor="end" fill="#94a3b8" fontSize="10">0-30 min</text>
                      </>
                    );
                  })()}
                </svg>
              </div>
            </section>

            {/* Per-Minute Delay Reduction Table */}
            <section style={{ ...cardStyle, marginTop: 14 }}>
              <h2 style={{ margin: "0 0 10px", fontSize: "1.1rem", fontWeight: 700 }}>
                1-Minute Delay Reduction Log (0-1 to 0-30 min)
              </h2>
              <div style={{ overflowX: "auto", maxHeight: 300 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.83rem" }}>
                  <thead>
                    <tr style={{ background: "#1e293b", textAlign: "left", position: "sticky", top: 0 }}>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Min</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Flow (veh/min)</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Density (veh/100m)</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Fixed Delay (s/veh)</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Split Delay (s/veh)</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>DRL Delay (s/veh)</th>
                      <th style={{ padding: "7px 9px", border: "1px solid rgba(148,163,184,0.22)" }}>Delay Saved</th>
                    </tr>
                  </thead>
                  <tbody>
                    {timelineSeries.map((pt, idx) => {
                      const active = idx === minuteIdx;
                      return (
                        <tr
                          key={pt.label}
                          onClick={() => {
                            setMinuteIdx(idx);
                            setElapsedInMin(0);
                          }}
                          style={{
                            cursor: "pointer",
                            background: active ? "rgba(52,211,153,0.18)" : "transparent",
                            fontWeight: active ? 700 : 400,
                          }}
                        >
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{pt.label}</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{pt.flow}</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{pt.density}</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{pt.fixedDelay} s</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)" }}>{pt.splitDelay} s</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)", color: "#4ade80" }}>{pt.drlDelay} s</td>
                          <td style={{ padding: "6px 9px", border: "1px solid rgba(148,163,184,0.16)", color: "#34d399" }}>-{pt.savedSec} s (~40%)</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {/* Camera Image + Background YOLO */}
        <section
          style={{
            marginTop: 14,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
            gap: 14,
          }}
        >
          <div style={cardStyle}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>Junction Camera Snapshot</h2>
              <input type="file" accept="image/*" onChange={handleCameraUpload} style={{ fontSize: "0.8rem" }} />
            </div>
            <div style={{ marginTop: 12 }}>
              {cameraUrl ? (
                <img
                  src={cameraUrl}
                  alt="Junction camera snapshot"
                  style={{ width: "100%", maxHeight: 270, objectFit: "cover", borderRadius: 10 }}
                />
              ) : (
                <div
                  style={{
                    height: 210,
                    borderRadius: 10,
                    background: "#020617",
                    color: "#94a3b8",
                    border: "1px dashed rgba(148,163,184,0.3)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: 12,
                  }}
                >
                  Upload a camera snapshot for Aswini or Patturaikkal junction.
                </div>
              )}
            </div>
          </div>

          <div style={cardStyle}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700 }}>Background YOLO Runner</h2>
              {!bgYoloRunning ? (
                <button
                  type="button"
                  onClick={startBackgroundYolo}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 8,
                    border: "1px solid #38bdf8",
                    background: "#0284c7",
                    color: "#fff",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Start Background YOLO
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopBackgroundYolo}
                  style={{
                    padding: "7px 14px",
                    borderRadius: 8,
                    border: "1px solid #f87171",
                    background: "#991b1b",
                    color: "#fff",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Stop Background YOLO
                </button>
              )}
            </div>
            {bgYoloRunning && bgYoloUrl ? (
              <div style={{ marginTop: 12 }}>
                <img
                  src={bgYoloUrl}
                  alt="Background YOLO stream"
                  onError={() => {
                    setBgYoloRunning(false);
                    setBgYoloUrl("");
                    setErrorMsg("Background YOLO stream could not load.");
                  }}
                  style={{ width: "100%", maxHeight: 270, objectFit: "contain", borderRadius: 10, background: "#020617" }}
                />
              </div>
            ) : null}
          </div>
        </section>
      </main>
    </div>
  );
}
