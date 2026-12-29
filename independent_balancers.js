(function () {
  'use strict';

  // Independent Lampa balancer plugin scaffold.
  // No WTCH/Showy endpoints, subscription checks, tokens or telemetry are used.

  var PLUGIN_ID = 'independent_balancers';
  var PLUGIN_VERSION = '0.1.0';
  var adapters = [];
  var activeComponent = null;

  function log() {
    if (window.console && console.log) console.log.apply(console, ['[IndependentBalancers]'].concat([].slice.call(arguments)));
  }

  function notify(message) {
    if (window.Lampa && Lampa.Notice && Lampa.Notice.show) Lampa.Notice.show(message);
    else log(message);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function normalizeMovie(movie) {
    movie = movie || {};
    return {
      title: movie.title || movie.name || movie.original_title || movie.original_name || '',
      original_title: movie.original_title || movie.original_name || '',
      year: movie.release_date ? String(movie.release_date).slice(0, 4) : (movie.year || ''),
      id: movie.id || movie.kinopoisk_id || movie.imdb_id || '',
      movie: movie
    };
  }

  function registerAdapter(adapter) {
    if (!adapter || !adapter.id || !adapter.title) return false;
    for (var i = 0; i < adapters.length; i++) {
      if (adapters[i].id === adapter.id) {
        adapters[i] = adapter;
        return true;
      }
    }
    adapters.push(adapter);
    return true;
  }

  // Adapter contract:
  // search({title, year, movie}, callback)
  // callback(null, [{title, url, quality, voice, season, episode, ...}])
  // play(result, movie) may optionally return a Lampa-compatible playback URL/object.
  function addStub(id, title, note) {
    registerAdapter({
      id: id,
      title: title,
      note: note || 'Адаптер пока не подключён',
      ready: false,
      search: function (params, callback) {
        callback(null, []);
      }
    });
  }

  // Known source names mentioned in the supplied script. These are placeholders,
  // not claims that the services currently work or have public APIs.
  addStub('filmix', 'Filmix');
  addStub('rezka', 'HDrezka');
  addStub('fxapi', 'FXAPI');
  addStub('kinopub', 'KinoPub');
  addStub('collaps', 'Collaps');
  addStub('hdvb', 'HDVB');
  addStub('kodik', 'Kodik');
  addStub('alloha', 'Alloha');
  addStub('kinogo', 'Kinogo');
  addStub('vidlink', 'Vidlink');
  addStub('vidsrc', 'VidSrc');
  addStub('videasy', 'Videasy');
  addStub('smashystream', 'SmashyStream');

  function BalancersComponent(object) {
    var self = this;
    var movie = normalizeMovie(object && (object.movie || object));
    var root = $('<div class="ib-screen">');
    var list = $('<div class="ib-list">');
    var status = $('<div class="ib-status">Выберите источник для поиска</div>');
    var heading = $('<div class="ib-heading">Независимые источники</div>');
    var searchTitle = $('<div class="ib-movie-title">' + escapeHtml(movie.title || 'Без названия') +
      (movie.year ? ' (' + escapeHtml(movie.year) + ')' : '') + '</div>');
    var destroyed = false;

    function render() {
      root.empty().append(heading).append(searchTitle).append(status).append(list);
      list.empty();
      adapters.forEach(function (adapter) {
        var item = $('<div class="ib-source">' +
          '<div class="ib-source-name">' + escapeHtml(adapter.title) + '</div>' +
          '<div class="ib-source-note">' + escapeHtml(adapter.ready ? 'Готов к поиску' : adapter.note) + '</div>' +
          '</div>');
        item.on('hover:enter', function () { selectAdapter(adapter); });
        item.on('click', function () { selectAdapter(adapter); });
        list.append(item);
      });
      if (Lampa.Controller && Lampa.Controller.toggle) Lampa.Controller.toggle('content');
      if (Lampa.Controller && Lampa.Controller.enable) Lampa.Controller.enable('content');
    }

    function selectAdapter(adapter) {
      if (destroyed) return;
      if (!adapter.ready) {
        status.text(adapter.title + ': адаптер-заглушка. Добавьте реализацию search() в секцию адаптеров файла.');
        notify(adapter.title + ': источник пока не подключён');
        return;
      }
      status.text('Поиск: ' + adapter.title + '…');
      adapter.search({ title: movie.title, year: movie.year, movie: movie.movie }, function (error, results) {
        if (destroyed) return;
        if (error) {
          status.text('Ошибка поиска: ' + error.message);
          return;
        }
        results = results || [];
        if (!results.length) {
          status.text('Ничего не найдено в источнике ' + adapter.title);
          return;
        }
        showResults(adapter, results);
      });
    }

    function showResults(adapter, results) {
      list.empty();
      status.text('Результаты: ' + adapter.title);
      results.forEach(function (result) {
        var meta = [result.quality, result.voice, result.season ? 'Сезон ' + result.season : '']
          .filter(Boolean).join(' · ');
        var item = $('<div class="ib-source"><div class="ib-source-name">' +
          escapeHtml(result.title || movie.title) + '</div><div class="ib-source-note">' +
          escapeHtml(meta || 'Качество/озвучка не указаны') + '</div></div>');
        item.on('hover:enter', function () { playResult(adapter, result); });
        item.on('click', function () { playResult(adapter, result); });
        list.append(item);
      });
    }

    function playResult(adapter, result) {
      if (typeof adapter.play !== 'function') {
        notify('Для этого источника не реализован запуск воспроизведения');
        return;
      }
      var playback = adapter.play(result, movie.movie);
      if (!playback) {
        notify('Источник не вернул данные для воспроизведения');
        return;
      }
      if (typeof playback === 'string') playback = { url: playback };
      if (playback.url && Lampa.Player && Lampa.Player.play) {
        Lampa.Player.play(playback);
      } else {
        notify('Адаптер должен вернуть объект с url, совместимый с плеером Lampa');
      }
    }

    this.create = function () { render(); };
    this.render = function () { return root; };
    this.start = function () { render(); };
    this.pause = function () {};
    this.stop = function () {};
    this.back = function () { Lampa.Activity.backward(); };
    this.destroy = function () { destroyed = true; root.remove(); };
  }

  function addStyles() {
    if (document.getElementById('independent-balancers-style')) return;
    var css = '' +
      '.ib-screen{padding:1.5em 2em;color:#fff;}' +
      '.ib-heading{font-size:1.7em;font-weight:600;margin-bottom:.6em;}' +
      '.ib-movie-title{font-size:1.15em;opacity:.85;margin-bottom:1em;}' +
      '.ib-status{font-size:1em;opacity:.8;margin:0 0 1em;min-height:1.4em;}' +
      '.ib-list{display:flex;flex-direction:column;}' +
      '.ib-source{padding:.85em 1em;margin:.2em 0;border-radius:.35em;background:rgba(255,255,255,.07);}' +
      '.ib-source.focus,.ib-source:hover{background:rgba(255,255,255,.17);}' +
      '.ib-source-name{font-size:1.1em;font-weight:600;}' +
      '.ib-source-note{font-size:.85em;opacity:.65;margin-top:.25em;}';
    var style = document.createElement('style');
    style.id = 'independent-balancers-style';
    style.type = 'text/css';
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);
  }

  function openPlugin(movie) {
    if (!window.Lampa || !Lampa.Activity) return;
    addStyles();
    Lampa.Component.add('independent_balancers', BalancersComponent);
    Lampa.Activity.push({
      title: 'Источники воспроизведения',
      component: 'independent_balancers',
      movie: movie || {},
      page: 1
    });
  }

  function install() {
    if (!window.Lampa || !Lampa.Listener || !Lampa.Manifest) return false;
    if (window[PLUGIN_ID + '_installed']) return true;
    window[PLUGIN_ID + '_installed'] = true;

    Lampa.Manifest.plugins = {
      type: 'video',
      version: PLUGIN_VERSION,
      name: 'Независимые балансеры',
      description: 'Поиск по независимым источникам воспроизведения',
      component: 'independent_balancers',
      onContextMenu: function () {
        return { name: 'Найти в независимых источниках', description: 'Поиск фильма или сериала' };
      },
      onContextLauch: function (object) {
        openPlugin(object || {});
      }
    };

    Lampa.Listener.follow('full', function (event) {
      if (!event || !event.object || !event.object.movie) return;
      var card = event.object.movie;
      var view = $('.view--torrent');
      if (!view.length || view.find('.ib-open-button').length) return;
      var button = $('<div class="full-start__button selector ib-open-button"><span>Независимые источники</span></div>');
      button.on('hover:enter', function () { openPlugin(card); });
      button.on('click', function () { openPlugin(card); });
      view.after(button);
    });

    // Public extension point for adding real adapters from this file or another plugin.
    window.IndependentBalancerPlugin = {
      version: PLUGIN_VERSION,
      registerAdapter: registerAdapter,
      getAdapters: function () { return adapters.slice(); },
      open: openPlugin
    };

    log('installed', PLUGIN_VERSION, 'adapters:', adapters.length);
    return true;
  }

  var attempts = 0;
  var timer = setInterval(function () {
    attempts++;
    if (install() || attempts > 80) clearInterval(timer);
  }, 250);
})();
