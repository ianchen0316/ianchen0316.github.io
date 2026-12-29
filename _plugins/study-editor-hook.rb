# frozen_string_literal: true

require 'cgi'

# Inject the editor only into generated post pages. The source path is supplied
# by Jekyll rather than guessed from a post's permalink (which may use a slug).
Jekyll::Hooks.register :posts, :post_render do |post|
  path = post.relative_path.sub(%r{\A/}, '')
  next unless path.start_with?('_posts/') && path.match?(/\.(md|markdown)\z/i)

  base = post.site.config['baseurl'].to_s
  css = CGI.escapeHTML("#{base}/assets/css/study-editor.css?v=2")
  js = CGI.escapeHTML("#{base}/assets/js/study-editor.js?v=2")
  source = CGI.escapeHTML(path)
  tags = %(<link rel="stylesheet" href="#{css}"><script defer src="#{js}" data-source="#{source}"></script>)
  # Chirpy can omit optional closing tags when compressing HTML.
  if post.output.match?(%r{</head>}i)
    post.output = post.output.sub(%r{</head>}i) { |tag| tags + tag }
  elsif post.output.match?(/<head(?:\s[^>]*)?>/i)
    post.output = post.output.sub(/<head(?:\s[^>]*)?>/i) { |tag| tag + tags }
  elsif post.output.match?(/<html(?:\s[^>]*)?>/i)
    post.output = post.output.sub(/<html(?:\s[^>]*)?>/i) { |tag| tag + tags }
  end
end
