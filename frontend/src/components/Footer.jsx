import { Leaf } from "lucide-react";
import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6 lg:px-8">
        <div className="flex items-center gap-2 text-slate-700">
          <Leaf className="h-5 w-5 text-brand-600" />
          <span className="font-bold">FoodRescue</span>
          <span className="text-sm text-slate-500">— Reduce Food Waste, Feed More People</span>
        </div>
        <div className="flex items-center gap-5 text-xs text-slate-500">
          <Link to="/about" className="hover:text-brand-600">Architecture</Link>
          <Link to="/donations" className="hover:text-brand-600">Available Food</Link>
          <span>MCA 4th Semester Final Project • React + Django + FastAPI + MySQL</span>
        </div>
      </div>
    </footer>
  );
}
