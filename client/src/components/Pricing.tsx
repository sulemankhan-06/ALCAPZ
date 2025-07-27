import React from 'react';

export default function Pricing(): React.JSX.Element {
  return (
    <section id="pricing" className="py-16">
      <div className="container mx-auto px-4">
        <div className="text-center mb-16">
          <h2 className="font-display text-3xl md:text-4xl font-bold mb-4 text-white">Simple Pricing</h2>
          <p className="text-muted-foreground max-w-2xl mx-auto">Choose the plan that works best for your caption generation needs</p>
        </div>

        {/* Transparent pricing callout */}
        <div className="max-w-4xl mx-auto mb-16 bg-gradient-to-r from-primary/10 to-purple-500/10 rounded-xl p-6 border border-primary/30">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex-1">
              <h3 className="font-display font-bold text-2xl mb-3 text-white">Transparent Per-Minute Pricing</h3>
              <p className="text-muted-foreground mb-4">In addition to our subscription plans, we offer straightforward per-minute pricing for all your closed caption needs.</p>
              <div className="flex items-baseline gap-2">
                <span className="font-display font-bold text-4xl bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-500">$0.99</span>
                <span className="text-muted-foreground text-lg">cents per minute</span>
              </div>
            </div>
            <div className="md:w-1/3 bg-card rounded-xl p-5 border border-gray-800">
              <h4 className="font-medium text-white mb-3">Pricing Example</h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">5-minute video:</span>
                  <span className="text-white font-medium">$4.95</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">10-minute podcast:</span>
                  <span className="text-white font-medium">$9.90</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">30-minute lecture:</span>
                  <span className="text-white font-medium">$29.70</span>
                </div>
                <div className="border-t border-gray-800 pt-2 mt-2">
                  <div className="flex items-center text-xs text-muted-foreground">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1 text-green-500" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                    </svg>
                    No monthly minimums or commitments
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
