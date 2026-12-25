import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Scan from './pages/Scan.jsx';
import Review from './pages/Review.jsx';
import Result from './pages/Result.jsx';
import History from './pages/History.jsx';
import CommunityMap from './pages/CommunityMap.jsx';
import Inspector from './pages/Inspector.jsx';
import About from './pages/About.jsx';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/scan" element={<Scan />} />
        <Route path="/review" element={<Review />} />
        <Route path="/result" element={<Result />} />
        <Route path="/history" element={<History />} />
        <Route path="/map" element={<CommunityMap />} />
        <Route path="/inspector" element={<Inspector />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
