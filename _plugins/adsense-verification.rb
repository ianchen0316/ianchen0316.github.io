# frozen_string_literal: true

# Verification only. No ad or tracking JavaScript is loaded by this plugin.
# Keep the account ID blank until the site owner supplies a real publisher ID.
module StudyNotebookAdSense
  def self.publisher_id(site)
    id = site.config.dig('adsense', 'publisher_id').to_s.strip.sub(/\Aca-/, '')
    id.match?(/\Apub-\d{16}\z/) ? id : nil
  end

  class VerificationFiles < Jekyll::Generator
    safe true
    priority :low

    def generate(site)
      id = StudyNotebookAdSense.publisher_id(site)
      return unless id

      # Only generate ads.txt once a real ID is configured.
      page = Jekyll::PageWithoutAFile.new(site, site.source, '', 'ads.txt')
      page.data['layout'] = nil
      page.data['sitemap'] = false
      page.content = "google.com, #{id}, DIRECT, f08c47fec0942fa0\n"
      site.pages << page
    end
  end
end

# Google allows ownership verification via metadata, without executing ad scripts.
Jekyll::Hooks.register :pages, :post_render do |page|
  next unless page.url == '/' || page.url == '/index.html'
  id = StudyNotebookAdSense.publisher_id(page.site)
  next unless id && page.output

  meta = %(<meta name="google-adsense-account" content="ca-#{id}">)
  if page.output.match?(%r{</head>}i)
    page.output = page.output.sub(%r{</head>}i) { |tag| meta + tag }
  elsif page.output.match?(/<head(?:\s[^>]*)?>/i)
    page.output = page.output.sub(/<head(?:\s[^>]*)?>/i) { |tag| tag + meta }
  elsif page.output.match?(/<html(?:\s[^>]*)?>/i)
    page.output = page.output.sub(/<html(?:\s[^>]*)?>/i) { |tag| tag + meta }
  end
end
