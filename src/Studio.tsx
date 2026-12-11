{/* HERO BOTTOM — repartido en el ancho, pegado abajo */}
<div className="absolute inset-x-0 bottom-6 md:bottom-8 z-20 text-white px-6 md:px-16">
  <div className="max-w-7xl mx-auto">
    <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12 items-end">
      {/* Columna 1: ubicación + titular */}
      <div className="md:col-span-6 lg:col-span-5">
        <p className="text-[10px] md:text-xs tracking-[0.3em] uppercase text-white/70 mb-3">
          Corby, Northamptonshire
        </p>
        <h2 className="text-2xl md:text-4xl lg:text-5xl font-light leading-[1.05]">
          Full‑service architecture practice,
          <br className="hidden md:block" /> from planning permission to
          completed build.
        </h2>
      </div>

      {/* Columna 2: párrafo */}
      <div className="md:col-span-4 lg:col-span-4 md:col-start-7">
        <p className="text-sm md:text-base text-white/80 leading-relaxed max-w-md md:ml-auto">
          DB+ designs extensions, new builds and full architectural projects
          across Corby and a 20‑mile radius, backed by BIM‑led technical
          delivery and RIBA/ARB‑registered expertise.
        </p>
      </div>

      {/* Columna 3: CTA */}
      <div className="md:col-span-2 lg:col-span-3 flex md:justify-end">
        <button
          onClick={() => navigate('/enquiry')}
          className="bg-white text-black px-6 py-3 rounded-full text-sm font-semibold hover:bg-red-600 hover:text-white transition-all"
        >
          Start your project
        </button>
      </div>
    </div>
  </div>
</div>
