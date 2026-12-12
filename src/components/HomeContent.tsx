import React from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';

interface HomeContentProps {
  onNavigate: (path: string) => void;
}

const HomeContent: React.FC<HomeContentProps> = ({ onNavigate }) => {
  return (
    <div className="bg-white text-black">
      {/* INTRO SECTION */}
      <div className="max-w-6xl mx-auto px-6 md:px-10 py-20 md:py-28">
        <h2 className="text-3xl md:text-5xl font-light mb-4 tracking-tight leading-tight">
          Residential Architecture & Building Consultancy
        </h2>
        <p className="text-xl md:text-2xl text-gray-500 font-light mb-16 max-w-3xl">
          Designing homes that perform as well as they look.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 md:gap-20">
          {/* LEFT COLUMN: THE PROBLEM */}
          <div>
            <h3 className="text-2xl font-light mb-6 text-black">
              Planning a New Build, Extension or Home Upgrade?
            </h3>
            <p className="text-base text-gray-600 leading-relaxed mb-8">
              Your home may be too small, expensive to heat, or suffering from persistent defects. Whether you are starting from a blank plot or upgrading an existing property, understanding the root cause is the first step towards finding the right solution.
            </p>
            
            <button 
              onClick={() => onNavigate('/enquiry')} 
              className="inline-flex items-center gap-3 bg-black text-white px-8 py-4 rounded-full text-sm font-semibold hover:bg-red-600 transition-all group"
            >
              Start your project
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

          {/* RIGHT COLUMN: THE SOLUTION (SEO BRUSHSTROKES) */}
          <div className="bg-neutral-50 p-8 md:p-10 rounded-3xl border border-black/5">
            <h3 className="text-xl font-medium mb-6 text-black">
              How we approach your project:
            </h3>
            <ul className="space-y-6 text-gray-600 text-sm leading-relaxed">
              <li className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-black font-semibold block mb-1">Integrated Design</strong>
                  We balance space, light, structure, and energy efficiency, so your home functions seamlessly as a single system.
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-black font-semibold block mb-1">Coordinated 3D (BIM) Modeling</strong>
                  We catch design conflicts early within an intelligent 3D model, avoiding expensive surprises on site.
                </div>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-black font-semibold block mb-1">Balanced Energy & Comfort</strong>
                  Proper insulation, smart ventilation, and solar control to keep your home warm in winter without overheating in summer.
                </div>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* KNOWLEDGE HUB / CALCULATORS SHORTCUT */}
      <div className="bg-black text-white py-16 md:py-20">
        <div className="max-w-6xl mx-auto px-6 md:px-10 flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="max-w-2xl">
            <h3 className="text-2xl md:text-3xl font-light mb-3">
              Explore Options Before Making Expensive Decisions
            </h3>
            <p className="text-white/60 text-sm md:text-base leading-relaxed">
              Building technology and energy choices are changing fast. Use our free interactive calculators and technical guides to estimate solar PV requirements, explore battery storage sizing, and run the numbers before committing.
            </p>
          </div>
          <button 
            onClick={() => onNavigate('/home-insight')} 
            className="shrink-0 bg-white text-black px-6 py-3 rounded-full text-sm font-semibold hover:bg-red-600 hover:text-white transition-all"
          >
            Explore Knowledge Hub
          </button>
        </div>
      </div>

      {/* LOCAL SEO SECTION */}
      <div className="max-w-6xl mx-auto px-6 md:px-10 py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
          <div>
            <h3 className="text-2xl font-light mb-6 text-black">
              Local Expertise Across Northamptonshire
            </h3>
            <p className="text-gray-600 text-sm leading-relaxed mb-6">
              Based in Corby, we work with homeowners, self-builders, and property developers across the region. We provide architectural and building solutions tailored to the local climate, planning regulations, and vernacular.
            </p>
            <div className="grid grid-cols-2 gap-4 text-sm font-medium text-black">
              <div className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-red-600 rounded-full" /> Corby & Kettering</div>
              <div className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-red-600 rounded-full" /> Wellingborough & Rushden</div>
              <div className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-red-600 rounded-full" /> Market Harborough</div>
              <div className="flex items-center gap-2"><div className="w-1.5 h-1.5 bg-red-600 rounded-full" /> Oundle & Stamford</div>
            </div>
          </div>

          <div className="flex flex-col justify-center md:items-end">
            <h3 className="text-2xl md:text-3xl font-light mb-4 text-black md:text-right">
              Plan with Confidence.<br />Build with Clarity.
            </h3>
            <p className="text-gray-600 text-sm leading-relaxed mb-8 md:text-right max-w-sm">
              Whether you are starting from a blank plot, expanding your layout, resolving a structural defect, or upgrading your energy systems, let's turn your questions into a workable solution.
            </p>
            <button 
              onClick={() => onNavigate('/enquiry')} 
              className="bg-red-600 text-white px-8 py-4 rounded-full text-sm font-semibold hover:bg-black transition-all w-fit"
            >
              Get in touch
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HomeContent;
