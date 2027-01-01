//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));

/* Icons: Lucide (ISC licence, lucide.dev), WhatsApp glyph: Simple Icons (CC0) */
var ICONS = {"house": "<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\" /> <path d=\"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\" />", "cookie": "<path d=\"M11 17h.01\" /> <path d=\"M11.496 2c.324-.016.558.292.529.615a4 4 0 0 0 4.235 4.368.713.713 0 0 1 .758.757 4 4 0 0 0 4.366 4.237c.323-.03.63.204.614.527a10 10 0 0 1-2.915 6.566A1 1 0 1 1 4.93 4.918 10 10 0 0 1 11.496 2\" /> <path d=\"M12 12h.01\" /> <path d=\"M16 16h.01\" /> <path d=\"M16 3h.01\" /> <path d=\"M21 4h.01\" /> <path d=\"M21 8h.01\" /> <path d=\"M7 14h.01\" /> <path d=\"M9 8h.01\" />", "tree-pine": "<path d=\"m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7z\" /> <path d=\"M12 22v-3\" />", "cake": "<path d=\"M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8\" /> <path d=\"M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1\" /> <path d=\"M2 21h20\" /> <path d=\"M7 8v3\" /> <path d=\"M12 8v3\" /> <path d=\"M17 8v3\" /> <path d=\"M7 4h.01\" /> <path d=\"M12 4h.01\" /> <path d=\"M17 4h.01\" />", "snowflake": "<path d=\"m10 20-1.25-2.5L6 18\" /> <path d=\"M10 4 8.75 6.5 6 6\" /> <path d=\"m14 20 1.25-2.5L18 18\" /> <path d=\"m14 4 1.25 2.5L18 6\" /> <path d=\"m17 21-3-6h-4\" /> <path d=\"m17 3-3 6 1.5 3\" /> <path d=\"M2 12h6.5L10 9\" /> <path d=\"m20 10-1.5 2 1.5 2\" /> <path d=\"M22 12h-6.5L14 15\" /> <path d=\"m4 10 1.5 2L4 14\" /> <path d=\"m7 21 3-6-1.5-3\" /> <path d=\"m7 3 3 6h4\" />", "sparkles": "<path d=\"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z\" /> <path d=\"M20 2v4\" /> <path d=\"M22 4h-4\" /> <circle cx=\"4\" cy=\"20\" r=\"2\" />", "cake-slice": "<path d=\"M16 13H3\" /> <path d=\"M16 17H3\" /> <path d=\"m7.2 7.9-3.388 2.5A2 2 0 0 0 3 12.01V20a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-8.654c0-2-2.44-6.026-6.44-8.026a1 1 0 0 0-1.082.057L10.4 5.6\" /> <circle cx=\"9\" cy=\"7\" r=\"2\" />", "train-front": "<path d=\"M8 3.1V7a4 4 0 0 0 8 0V3.1\" /> <path d=\"m9 15-1-1\" /> <path d=\"m15 15 1-1\" /> <path d=\"M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z\" /> <path d=\"m8 19-2 3\" /> <path d=\"m16 19 2 3\" />", "flower-2": "<path d=\"M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1\" /> <circle cx=\"12\" cy=\"8\" r=\"2\" /> <path d=\"M12 10v12\" /> <path d=\"M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5\" /> <path d=\"M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5\" />", "candy": "<path d=\"M10 7v10.9\" /> <path d=\"M14 6.1V17\" /> <path d=\"M16 7V3a1 1 0 0 1 1.707-.707 2.5 2.5 0 0 0 2.152.717 1 1 0 0 1 1.131 1.131 2.5 2.5 0 0 0 .717 2.152A1 1 0 0 1 21 8h-4\" /> <path d=\"M16.536 7.465a5 5 0 0 0-7.072 0l-2 2a5 5 0 0 0 0 7.07 5 5 0 0 0 7.072 0l2-2a5 5 0 0 0 0-7.07\" /> <path d=\"M8 17v4a1 1 0 0 1-1.707.707 2.5 2.5 0 0 0-2.152-.717 1 1 0 0 1-1.131-1.131 2.5 2.5 0 0 0-.717-2.152A1 1 0 0 1 3 16h4\" />", "wine": "<path d=\"M8 22h8\" /> <path d=\"M7 10h10\" /> <path d=\"M12 15v7\" /> <path d=\"M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5\" />", "lightbulb": "<path d=\"M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5\" /> <path d=\"M9 18h6\" /> <path d=\"M10 22h4\" />", "gift": "<path d=\"M12 7v14\" /> <path d=\"M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8\" /> <path d=\"M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5\" /> <rect x=\"3\" y=\"7\" width=\"18\" height=\"4\" rx=\"1\" />", "citrus": "<path d=\"M21.66 17.67a1.08 1.08 0 0 1-.04 1.6A12 12 0 0 1 4.73 2.38a1.1 1.1 0 0 1 1.61-.04z\" /> <path d=\"M19.65 15.66A8 8 0 0 1 8.35 4.34\" /> <path d=\"m14 10-5.5 5.5\" /> <path d=\"M14 17.85V10H6.15\" />", "grape": "<path d=\"M22 5V2l-5.89 5.89\" /> <circle cx=\"16.6\" cy=\"15.89\" r=\"3\" /> <circle cx=\"8.11\" cy=\"7.4\" r=\"3\" /> <circle cx=\"12.35\" cy=\"11.65\" r=\"3\" /> <circle cx=\"13.91\" cy=\"5.85\" r=\"3\" /> <circle cx=\"18.15\" cy=\"10.09\" r=\"3\" /> <circle cx=\"6.56\" cy=\"13.2\" r=\"3\" /> <circle cx=\"10.8\" cy=\"17.44\" r=\"3\" /> <circle cx=\"5\" cy=\"19\" r=\"3\" />", "bottle-wine": "<path d=\"M10 3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v2a6 6 0 0 0 1.2 3.6l.6.8A6 6 0 0 1 17 13v8a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-8a6 6 0 0 1 1.2-3.6l.6-.8A6 6 0 0 0 10 5z\" /> <path d=\"M17 13h-4a1 1 0 0 0-1 1v3a1 1 0 0 0 1 1h4\" />", "hexagon": "<path d=\"M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16\" />", "gem": "<path d=\"M10.5 3 8 9l4 13 4-13-2.5-6\" /> <path d=\"M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 .013 2.382l-7.99 10.986a2 2 0 0 1-3.247 0l-7.99-10.986A2 2 0 0 1 2.4 7.8l2.998-3.997A2 2 0 0 1 7 3z\" /> <path d=\"M2 9h20\" />", "music": "<path d=\"M21 16V3a1 1 0 0 0-1.28-.96l-10 2.917a1 1 0 0 0-.72.96V19\" /> <circle cx=\"18\" cy=\"16\" r=\"3\" /> <circle cx=\"6\" cy=\"19\" r=\"3\" />", "watch": "<path d=\"M12 10v2.2l1.6 1\" /> <path d=\"m16.13 7.66-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05\" /> <path d=\"m7.88 16.36.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05\" /> <circle cx=\"12\" cy=\"12\" r=\"6\" />", "mail": "<path d=\"m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7\" /> <rect x=\"2\" y=\"4\" width=\"20\" height=\"16\" rx=\"2\" />", "phone": "<path d=\"M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384\" />", "volume-2": "<path d=\"M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z\" /> <path d=\"M16 9a5 5 0 0 1 0 6\" /> <path d=\"M19.364 18.364a9 9 0 0 0 0-12.728\" />", "volume-x": "<path d=\"M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z\" /> <path d=\"m16.5 14.5 5-5\" /> <path d=\"m16.5 9.5 5 5\" />", "share-2": "<circle cx=\"18\" cy=\"5\" r=\"3\" /> <circle cx=\"6\" cy=\"12\" r=\"3\" /> <circle cx=\"18\" cy=\"19\" r=\"3\" /> <line x1=\"8.59\" x2=\"15.42\" y1=\"13.51\" y2=\"17.49\" /> <line x1=\"15.41\" x2=\"8.59\" y1=\"6.51\" y2=\"10.49\" />", "copy": "<rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\" /> <path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\" />", "check": "<path d=\"M20 6 9 17l-5-5\" />", "x": "<path d=\"M18 6 6 18\" /> <path d=\"m6 6 12 12\" />", "minus": "<path d=\"M5 12h14\" />", "plus": "<path d=\"M5 12h14\" /> <path d=\"M12 5v14\" />", "rotate-ccw": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\" /> <path d=\"M3 3v5h5\" />", "map-pin": "<path d=\"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0\" /> <circle cx=\"12\" cy=\"10\" r=\"3\" />", "truck": "<path d=\"M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2\" /> <path d=\"M15 18H9\" /> <path d=\"M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14\" /> <circle cx=\"17\" cy=\"18\" r=\"2\" /> <circle cx=\"7\" cy=\"18\" r=\"2\" />", "package": "<path d=\"M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z\" /> <path d=\"M12 22V12\" /> <polyline points=\"3.29 7 12 12 20.71 7\" /> <path d=\"m7.5 4.27 9 5.15\" />", "lock": "<rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\" ry=\"2\" /> <path d=\"M7 11V7a5 5 0 0 1 10 0v4\" />", "arrow-right": "<path d=\"M5 12h14\" /> <path d=\"m12 5 7 7-7 7\" />", "trophy": "<path d=\"M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2\" /> <path d=\"M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2\" /> <path d=\"M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3\" /> <path d=\"M4 22h16\" /> <path d=\"M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z\" /> <path d=\"M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3\" />", "move-horizontal": "<path d=\"m18 8 4 4-4 4\" /> <path d=\"M2 12h20\" /> <path d=\"m6 8-4 4 4 4\" />", "message-circle": "<path d=\"M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719\" />", "whatsapp": "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z", "play": "<path fill=\"currentColor\" d=\"M6 4.5a1.5 1.5 0 0 1 2.3-1.27l11.8 7.5a1.5 1.5 0 0 1 0 2.54l-11.8 7.5A1.5 1.5 0 0 1 6 19.5z\" />"};

/* Four tours. Every trip: from, to, real km by road, what Santa knows about this road */
var TOURS = [
  { start: 'Prague', stops: [
    ['Nuremberg', 294, 'Motorway all the way, almost a straight line.'],
    ['Strasbourg', 328, 'A normal road: past Karlsruhe, then over the Rhine.'],
    ['Milan', 478, 'The Alps are in the way, so it is longer. We take the Gotthard tunnel.'],
    ['Vienna', 885, 'No straight road here. We drive around the Alps.'],
    ['Prague', 333, 'Not the direct way. We go through Brno.']] },
  { start: 'Wrocław', stops: [
    ['Dresden', 269, 'The motorway goes almost straight to Dresden.'],
    ['Hamburg', 500, 'We have to go around Berlin. That makes it longer.'],
    ['Amsterdam', 466, 'A normal road: past Bremen, then to the west.'],
    ['Brussels', 202, 'A short one, almost straight. We pass Antwerp.'],
    ['Reims', 269, 'South, into France. The road makes a big turn.']] },
  { start: 'Paris', stops: [
    ['Lyon', 463, 'One long motorway to the south, almost straight.'],
    ['Barcelona', 640, 'Along the river, then along the sea. No big turns.'],
    ['Valencia', 350, 'Straight along the coast. The sea is on our left.'],
    ['Madrid', 355, 'A fast motorway from the beach to the hills. Almost straight.'],
    ['Porto', 560, 'Not the direct way. We go past Salamanca.']] },
  { start: 'Vienna', stops: [
    ['Budapest', 244, 'Flat and almost straight, past Győr.'],
    ['Ljubljana', 461, 'A normal road: past Lake Balaton, then into the hills.'],
    ['Venice', 242, 'We have to drive around the top of the sea.'],
    ['Salzburg', 436, 'The Alps again! The road goes a long way around.'],
    ['Zurich', 455, 'A big turn: first Munich, then Lake Constance.']] }
];
/* What waits in each city: icon, name, details, one line to smile */
var CARGO = {
  Nuremberg: ['cookie', 'Gingerbread', '6 pallets · dry', 'Nuremberg has baked it for 600 years.'],
  Strasbourg: ['tree-pine', 'Christmas trees', '5 pallets · fresh', 'The Christmas market here is from 1570.'],
  Milan: ['cake', 'Panettone', '7 pallets · +18 °C', 'Sweet bread from Milan. All Italy eats it.'],
  Vienna: ['snowflake', 'Snow globes', '4 pallets · fragile', 'The snow globe was invented in Vienna.'],
  Prague: ['sparkles', 'Glass tree balls', '3 pallets · fragile', 'Czech glass decorations are on the UNESCO list.'],
  Dresden: ['cake-slice', 'Christmas stollen', '6 pallets · dry', 'Dresden has had this cake since 1474.'],
  Hamburg: ['train-front', 'Toy trains', '5 pallets · fragile', 'The biggest model railway in the world is here.'],
  Amsterdam: ['flower-2', 'Fresh flowers', '8 pallets · +4 °C', 'Flowers do not like to wait.'],
  Brussels: ['candy', 'Chocolate pralines', '4 pallets · +16 °C', 'The praline was invented here in 1912.'],
  Reims: ['wine', 'Champagne', '9 pallets · +12 °C', 'Please drive softly. No shaking!'],
  Lyon: ['lightbulb', 'Christmas lights', '4 pallets · fragile', 'On 8 December the whole city lights candles.'],
  Barcelona: ['gift', 'Presents', '7 pallets · for 6 January', 'In Spain the Three Kings bring presents too.'],
  Valencia: ['citrus', 'Oranges', '10 pallets · +5 °C', 'December is orange season here.'],
  Madrid: ['grape', 'New Year grapes', '6 pallets · +2 °C', 'Spain eats 12 grapes at midnight on 31 December.'],
  Porto: ['bottle-wine', 'Port wine', '8 pallets · +14 °C', 'It comes only from the Douro valley.'],
  Budapest: ['candy', 'Christmas candy', '5 pallets · +16 °C', 'In Hungary it hangs on the Christmas tree.'],
  Ljubljana: ['hexagon', 'Honey', '4 pallets · dry', 'World Bee Day was an idea from Slovenia.'],
  Venice: ['gem', 'Murano glass', '3 pallets · fragile', 'Made on the island of Murano since 1291.'],
  Salzburg: ['music', 'Music boxes', '3 pallets · fragile', '“Silent Night” was first sung near Salzburg.'],
  Zurich: ['watch', 'Watches', '1 pallet · high value', 'Small, light and never late.']
};

var DATA = {"land":{"land":["hoNo6McRqETgBTsBQ-BHwD_BOAFEOKQBqE1BqCD2E_BiDjC6C9CoC9CsDnDgJxLwDpGsGxJUxBkCnDkBvCSLaCoCYiBTeFmBIcSwBPuCtBWMKNcIkBeWFJSlBSLaF4DIQUEC-C6BsCsBkDyBmBuBuCeSgBuBaWgD0BkG6CgCToDCmFZEMPIOe0CUSFUlBoBRSG0B8BgFiCiERiCnBcMcTuCrDIOP0BEoBYmCLUF4BesBuCcpCpDBbmCsDgCsBsDayCfmEuCQDKIYHoCkByBCWKwDbmBCqBd8BNINiD9BwDDwC1BY5BgCjDaBiDtCcB6BXQQIDeLWbSBQSuBUMWwBEeNMXaGOHsBjCCbsBM2BLeeDgBcagDqBgCP8BlB6C_EsCxBwBJeRWnBwCF0CrBcFoBZwCAmBRwBFwBfSbuBHeP0BGwBP-BEuCT8BYgGEiBHeIoBF0COgCAoGnBgBGMKIYeKwDGYFqCtBwBVwBxBgCrBgBDaGYSkBqB2BOiBVGlBwCkBkDM0BHQNeCcLoC1BgCNiBBcIYS8BC0BQoBPkBQoBPoBQ4CFuCeWHoEIgE8BQUYEacqBIRsBEOmDiCwBM2DNgCjBMfYXuBN6BhBiDO6DT2DlBePQVAvBKP2BrB4BRiBA6BiBkBwCMDoBSsDMiBWGYWKuBE2CbuBM-BxBMTBZvBxBeLmBUMJgBMiBJOcmBKYJmC-BgBIeDaWqBFWTT4BMMNYaWoBOeEoDVmElCoBeoCEcSyBCuE5BgDFqC1BuBlCmBd2CjBmBlB-CAcJcZaIsBPaVcGqBZkCLWO8BCC0BxBeNWgB4BuBCYZIftBRdGuBhBmCQ6BPKS0BIWUkCgBrBSDPTBjBSGOSIkBDGIIUDKFLdeGsBcuBgBiBkBSYkBjB0BRFENRBfOPesBKSZiB8BaQ8BC6BXOPUxCOLwBB6BPwDlDKlB0BLaVcEIQHmBc2BGmBeqBLedMlBiBlD2FlBkDRY7BSnCoBXHZUVkBToCLkEiB4DuB2BeoC2BwBkBQsBPQGMMLeOgBgDoBeDWSKUbMAsBSgBiBKTUFYDyDuB8BsBaBSTCNKNeVShB4BC2BXgBdOTYGWF4BrBmBMgBtBalCgDjCcTyCbUnCKXOnBkCjCIfoB5CqBRU1BsDTOM4CW0CQiBmCkDgE6D4CqBiBIuDX-BfSgBAgCjBYLcUqB","qTqtOuClBMNGRVlBYTSISNkCsBcoBGuB","0ySgnLB9DHDINDlBKLB5CP7BRVINaAkBTExCSLXjBHlCVXRnBIXPxCMTQGKpCgBjBGVVVOAyBjBmBnCANX5BrC3CPpB1CjDETPbGrBjBnCY9C7BhCBfjBvChDzBfQFhBjBFBTLKBDenBBRTbQTGhCPjBrBnByBTAhBa3DtBjCnDxCRXnBVTdMrBUPEbQZBbsB3BidkwC_OsF","kgSymItBkDpBoCvCmBTSNmBALJDLqBKMERSADPOIHVIJSOcRvB4BCgBY3BQPPkBBmCnBctBLHGDQqBC_BIxBoCZN1IzBZCdSBTxBVhCJBIXDZQxCoCFc5BgDpCgDjB6DzBqCaoCvBoBB4CLEAXdnBvBHRwBJGMEJgBhBcRkBCqBtBnBPOfgCPCGN_BIrBiBrBCHUhCcpBCNKR0BtDOrBuBd0BhDM1CTnBG_BNRPpBDtBhBZFTjBtCpBXhBZVLBhBhBjChBtBDpBMlBLfIlBHfTXG5BHdPpFRHTbHjJoBvDoBnCTtBgCH4BQoCOQDoBamBCHI-BXsBL2CGOWOAOUAVmBDUQDTeHkBNYJlBRTPKhDJxBYAqBNPCaLDEMvBDJGQDCGpBoBxBMTahBUIGXMCGODXeLGEVLMbDXqBHPbFLPMCALpBMELWH9COzBNFKNdBIRAPiBvClBVTtBDPJHIFXTEEFVBGPOHNjBXLOVTxBLGLHdWPCOPRVGhBMGWhBAQQJTXzBT9BHRRXqBIKVMEWHGWaITHRQIRsBGGZMLNMTdHJGJVdJhBCVQRTNWTZAfNVATFUTPVALOIUfDGNZEHHFRIFPXHUnBUOOaALoBLExBNESZGDPWRhBNJIFgBQUCUiBOISVDHEBQJDDMIGrBkBVkCLSTBLgBRFDOTCTd0BLetBLJPWEZVRBSjBELHaRFDUDGPgBNCQKBKLDLZFMdUQTnBPEZqBJHpBkBLHVWFJLORFFMnBH7BSTgBGgCnBHpBMFHrBcFOTHfILPVGCLLLqBFQtBwDlBAhBOHmBMwBHWdkCViBImBLcKMdNLXCKLPLgBThBdMECHLJYFPHyCNKQDRJJWCMjBLDGTYGGFHL0BnBVH3DsBNGGQ5CEVSvBGzBiBLABOjCEdgBjBHPEAWZJnBIfZRQLHBgBLbdUEYPQIKfErBvCCTiBhBLDLKHLGGGLkBDHdQEGQIRMAEHGUmBDDGaUyBrBQDGLNKfzBoBNDUUZRFBPKTBXPDBIXIBWPWLAKNJRPENSEnCPJCYLOlBHLRCTYbZNXMJiBREKQnBMNQNHHGHLNEITFRMJP9BVCHOApBNbAJOECNHd3BR9CJCTqCT2BhBUhBD1BZfDRMTHfIJjBtBPKzBIRDNNXBPT5BD3BWJWdfPvBjBbJIJjBLFzCeE8BJDIYJOZfEUHCbPJbRK7BdESXPFhBFaLI1BRlBDBTUEIdOHPLBZMIGTGUDSYCKISFFVaCiBjBDRXdeMKb5BXRWNCEdflBGGnB5CAXcVsBDgBKwDiDUsBlBOOEDiBaG2BuCOHALRLNjBOrBOFqB2BOJIK0ClB2BrBiBHUEqB3BjDO1BmBELpBhBjBHdVwBWKBLNhBNArBLHZQCNhBCARdFURhBpB-BtB-BEFJOPIEBNFPDIXZYRISMBGLNTgBfQGObPAGZPRPWTGRNPMJFhBgBvBXNnBGXNEuBvBEJJPtBpBjCbZ3BrCGQpBIIJMaGFTwCnDJDFXgBLGJJJKLmBVAvBLdfBjBiBTHhHgD3ByBzBGVYNDrCedHFRI9CUfATFxBbnBAhCPFC5BJlBQ_BoBEiBdWhBCvBMDEPLrBET6Bfe5BaZ-B1DqDZcGoBFMFsB_BwCPqBboBoBVMkBY2CYmCDkBb0BCOLkBASJKZebIRvBANKJRVLJTRAhBXUfSBENSQOJyDJgBEQKFY_B-BIWaC2BTyBhB6EtB-CTNY2BZiCIgCjBSTsCDqBI-BPUNExBUBSNhBTfFjBKXYjBAjCTlBAGd8BxBkB1BoGrC-B3BWOsBzBUCUW-D_BqCXoBAGRLRbClCgBdJxBA5EwBbaPBXRIJFHRJlBWIbKECFZV3CRzBbnBJCHZfYvBE7BPHa7BUZaBOPqILyFVmFnBuBhBe1BiCOkHJmBS6BFmFzBSRmCPyBzBe7BFzCRHAToBTMb6ClCuDjE4C9CkC1BmBxD2BXMdOKkC1CcHOfqBJqBhBmD1BsBtB4ChC0C1CqEjByBAqFlBuChB4GnB4C3B4BE0CX-BjBsB5BO_BDZmBAKLYSCMuBMsBhBcOxBQJOIoCkBmBoCiBHKgBc8BYoCDiCW-BHaLehB4D5CenBHeCqBMMD7BOVSI","qjPiH1Bc5BmCzB0D_BmCNsBZsB3B2HrCuCLAKjBQTHJuChCUtDQtBFVLaLGRHLPB7BvBFdjBHUkBkBSkBdmDd2B3BkBRNFGCcVUDoBiBoCqC0D4CiD0CyCgI-FuDgBWF-CjCShBBXQdDfKZQDOwBiCQiBFuDuJ1CoBNArBnB3BNrCCvBYrB-BIiBaKhBSDMQiBjBLHQRDHMLsBfYLqDbEbXhBGdgBVCNSrBGlCsC7BqBJUFDP6BN-DjBMFmBfYL0B7C2CZIpBDtCc_BJNVjBVhBSvDrBDJUHORuCnBjBAA9BpBhCI_BUNENJzBvC9DTNnDhBnC2BRPrBAtCtB_DjBnDabuBpBOzBBjBzBMxB2BrCiBTWlBqBJJbQlB2E3EALPFCPsBQUH0B3BOhBiBjBgBCqBzBcMUHNtBKCiBd_BFXWJDIdLDAXXpBGVvBtBbqBEMUMbQBMSO3BMzBdRCFUNBGjB7BWNzCNmCZYjCJOYFMhCiBzCG_C8BRcXM5EAXlBIbdU1BA7BhBPO9CdIkBlBKVFRROZgDjBarBSJHHlBb5BKpDHVKFSKqBXfpD1BNP0BWkDlBmCMyBP2BDsBTkCDgCIsBZMVPLIboB3BiBVUvBzDuDnBStBHRNPYVMHWbhB9BBlBfpB_BNhBMtDNRlBBK1BVBhBOLFA9BNTZFVpBxBLLhBHADWGOaKaBY6BqBOHoBIoBUCuBNN4BKMKAWRIQB0BVWJmBGWiBcWgCFSnBgB3CBpBWFazBELLCPQ9CU3BJHDgBf2B1BjBUkBmBUb-CnBkBtDI7C0B9B8BlBGFIJmBqB0BDuBV0BjBOaOCSjBqEPeFyBzB8C_B0EfqBX7BFQG2BPADIxBRLKG8BPNDTFQYmBCYjBZFMlBYIcsBSbeNBEQbaRpBdTPtBCbrBbAMSQFyBQURWY0DmBCchBlBiDcaIDFZKFIYOLMQCjBMIOcBOLCUWS2BEsCRYpBMmBkBUBJsBQsCC6CKSJcMOAMXgBNB_GiDxB6BXyBbrBkCtBSfHdfXMcZOPZNjCaRENlBRvBCHaZMPcDeMOAUgCiBNQKEBWQMrBWjBoBAaMFAKJIEamBLMLSlBLNuBCSSHkBNIOjBBNPFGOXEb0BpBoBEfTMKaSEdaCMGNUIB-BMQCnBiB_BWNKpBV6DXejB4CAgBRCLgBKuBuBsCPCFQ8BiEL2FkBqFiB2BD0BDclB-BCa7BbvBBrBe1BOVUJcT8D_BsBiBYA-CJiBeqCSmCJOW2BMgClDUBmBSI_BsBc6BlCMRODiCNDDKUsBDdiBQOZMIEJSEeNMgBYPIMMDJQQIBWQSkBHAQKIPiBGQyCyBBOWGWagCeAKiBmBCYoBsCpBMK6BqDsDDQUakBQgBesBYyDmB8LmCwCAKNQBgBIFqBXgBcYD8BZoBEYbCZerBgBXCNH7CgBVBBdVFAVbXPAiBkBEWHWTC9BdnCDtBITHhBQLD5C-BNUHuBLG1BI9BP_E8BRQFgBAqCHevBsCP4B7BwCjBarBMdyBvBYzB4BlBOpBwBAaXeJ0BfuBZSjB-BvBoBekBpC8CtBcHNqB9DCfJXnBZINRHEHSVsBXGT2B9BkBVoBxBkBVgBBe3BSEULSnBjBtBnCkBrBK9B0BrBJZUTDrBWtEaJDXlBDhBXbIJXrBPBAFeLBNbMLJESjBRVBNM_BCtBO3CBXOTAlBPtBA3CVRa7BBhBLARSPXH_BSEObYIQFIVGlBavBmCZDjBShBRTY3BpCrBAXWNBfQpB8BQUPOaEnE6DXK5BCpDb1BeZaFoBKSqBSiBuBoBScHWSDMrBQHMKoBkBkBiBQiBCaJCPTlBMDgCgCiCAWcUD8DmDMWRWpBMNZjBR9BjCpDLhClBlCItBcTDPwBYsBeQUW0COoCiBDaWSLOEKSDIWPcKMRKQKvBGBPNGBPdJNNNEEMlBtBCZjD9CZJlCEpCRZGTSLgBciCaC0CuCsCYwBEIUSQkBCbW7BCpDZnCYGnBbrBlBjBA_BJfPR_CXLGnBTvBJPTjBTzBEEPHN5BhCuCZWjBFPbJERfdlBMIQBaTYZDLMHaIOJDCOJFFMbJHWOGJEBShBBNOUUGasBgBR6BXmEciDae0BceIagC4C8BmD4F4D0BamB4DiDoC2DXe7BcQKPQXChBWrBAMvBUNAyBsBjBCVOEIZlBrBJdbTZJ1BGVfrBEIOFSMShCYHQIuBc0BQVFHQMEFUuBOKDRUIgBoBESXaGOyBlBWAdeR2BhBMIMbQlBABcTIHOnBMLNROzBXzBqBJFEYgBJLQWMMNDOiBFmBZoBoBYMiBJgBYKPSHYMmCB8B4CyBVINVHMH4COWSGWXcBUMNcSeEAGbKAS6BLoCAOVSGcUPWQCCSYIqBsBeOwBP-DYiD-BEaKGJMCWHLJEdYcmCWaHoBGkBQAMMVSsBQEYHQUGMWAeLUKEHIESKITmB_BLLrBNIXxBHIVZnBLBSNADKDJHABVhCvCLBhBSGTJGNJjBDHDapBVTjBKtBcfkBYCNI3BGlCSzCoCfFXEHoBSesBBaN2BcGgBjBSBSqBMBkBOgBJAKcwBUEHgBUuBQQNFXnBfWTkBJKKAYNqBmBUPO-BMmBUEUzBgBjDUIKjBEEKXKCIUABOUC_BUSgBXIVFOPbEHHQCLLRHRGHpBSIIhBUILfZFjBIIHLPZeXpBtBTNAQKbARUbNCLRHVdfiBOgCSWEWMIAe0BqBEYwCiDC2BIKkBHGYUKNCiBoBQoBPCOQEFGeiB6BqBoBDcaCLUAabHLWGeUDNSEYsB4B6BYHIIOHM6BkBBWbHNOhBBXXARTX3BMpB9BrBXILFJlBXJWDDFpBf_BRH5BGrBMbYImBVWJiBUEGYPPLGBSSKBUHKHRLSOoCayBHeMaFABOXzBxBXRIXXEhBMCCLNVGTNEBlBKBPJItBVIvB7BPlB9B7BPFPQdRF_CrCAjCyBC2DOaBKiBURIDWfqB1BjCnBUhBTJGRZFlBIvBRRNIINLOJdhChCLhBHjCIZ4BjCGdblC9BzCvBvBzCnBhBbrBFLGFYNbCxBZxBrBRtCJRjBM_BYMcRoB5BMCUXFLVWsBnDJ5CecJZQKmBAoBWmCBgBbQZe1C2BxBwBCaJyBMYgBeGQHYOSesBQkCCMHgCcMH6BE-DkBwCuBQS4Ba2BPOfTR1BPEDVCMPYNSX8CGmCdabTRNABNgBLAFjCAMNVPJAZcXCAFMBVRzBCLEFQUFQMrBIPpBHOFLtBWfNShBrCTRTCPLRRDJSOGXENaQKASHKREddIFNRvBvBzBVKiBTYUMJSEOxDCRkBRVRALN9BNXKTNTCxBoBjBLdiBHiBlBTnBGdQJDxB6BhCVKDkBSDZJDGNNCELlBMCRJHbAT7BdVJEEGkBsBJCCgBbWCMPBEMNSZKPHFMOEPMCINCNbnBAOJBRJIITGKQZNHJMJBJNARQKINJIFrBTBOHLFEbFBXaLCNdD3BnBzBZETJpB7CVBRkBFHTOjBlBGtBmBNlBdCvBMUaKMJMdKKAUYFIXOGaFmBICeuBYITHPGFOBgBYKALdHANXAbKDDT7BxBAYRCJQQIlBAdRFGPRILTINJVYQObEKHDNHBBLNIGTNTbaMIBcNcLFEO6BYIMtBFRcdnBIPbvBlCjB7CvCFzBNIJJTIRJRMdJZXFbPRZHELVViBJDLlBZcBENdHCKXHIHNBhBIElBKGINBRIFFRlChB3BLNIDbGbPFOlCFbrCbUfhC1CnBBVTDOdlB5BN_D3BpC_BhBjCpBjBQRWEkBkBawBiBVJ9CrBbVXFTKUKDQOIFAlBJPTHNIBYhCzCgB1BFzCYRLVMVZfiBpBHMIUAmBGNEMyBxBBVbvBCYTyBFJOTBjBZTCrCNfMHAhBWtBBjBTXvBHJ1BRZKMQDINDVcZOrBDNhBRVZ8BCYLIfKOKDLbDGZVKZNnCMCGLJhBtDfrBUnBfhDbHZRLDxBpBdBZZXZEfnBnBZXzBVDNOJLXUvBpBBLNJATNHLABSXCfREHXRKNgCMeSCZTfAVRebKnCBOQBaMGNDZbpBNBL5D9BNPFjB9CRNLMBXbJK3CrBNNGTRCnBNPOpBVgBoBHGBPNHhGrBAXRHrBF9CrBtCEtBLFHGPTPwBU4BL2BCkDesBcGSgBIKBCLWGgCeMDgBYQEbXCPRIzCnBoBGJHjBPJEZPThBSRJBhBSQNRBFZNO9B9BhDlBnBXLPRFRfNDjCpClBZxCDzCRlCxBLIpCAyBbZH9BE7BatCIgBQGMnBECKvBHRJDGZJDGAHOHATRGVPKHPDILJFBfeFAFnBDeDNPKRHFDS9C9B3BDPbhBJJLeIKAAFlCdpBrBlBLjCxCZPpClCAPtBlBIRFRbXSRKCOaSVNJMAFNiCoBLdONdbsDyByBEOBCJzBHbdhCXlD9CzB5BvBZ3CjEIJPtDS3CxB1D_DxC1B3BFLIHdVOOHK5CpBtBLJKVyBR-DNURFKaRYDHCeHDOiBFmBfERYIhBXrBFAEgBUQRcFDEWJIAUdCOcLUASSKpBDDIDNTDDGOIKiBHGFjBdJELJAALPBTNEFSKMRPENHITXpBrCxCXJIRPTQL2BFZHzBIBdLVGvBNLSRRRUNdDNPITb7BCRLjBGLwBSCZPRwDRZhBKRwBDrBbMFNf7B7B7BXPeESQC7C6BPFiBVFPZDHLnCHXRbKLQTRFMKUZIBcKGkBNlB4B3CQhDmChHwDMpBKBCLMKDPUBGIHGOBCXaLKRZQThBnBoBIQVJHGFTFQYURIFLVAXQhBuBDYKOHeNGGMJWRKTFBSUeMNBXMGGmBHGMiBYGFDeZFOQmBG-BNFARFkBIIMADLMKYkBLOIMKZLXeUBKwBwBIHHFKAUSLqBHCF0BXmBNdGnBFDLMJeQGLQSKDQZMtBrBXOKGRgDEoBY4BCmDa2DwB0DwC-CqBYsCyCqCSmBasBQ2G0FyEqCaRsByBYKCa2DgIIoBgB4BaoD8B4FgDsFmDuDyDwCesB8CwCkDmBawC6CqByCMkBkB2BacEsCDuDKsDZuDBkFhBuCOOYOBOqCDc_CgDhCqBNYEkCMekBkBqBYsBKUQyHiDoBG2BiBgK0C8EsC2B4BuBYwBoB-F2BmCqBuCMAWkBHIWUUCoB8BoB0CiB6E4EkCuDCeNUBadiBLoBF6BIgBA4BLUPAvBZvBAnD1B7BlCQNFXhBNWRETLT1BtBJrBNRIFlBXvHIxBTbEXPtDlBJLcVCNPNwBDMJENpBMEFNFlBYZZnCCvBclBuBrCoEb-CrCuDAuBc6B3BuCbqCAcgBuBFcWY6BcuDCYQYgBuCqBqBI6ByByBKTgCAyBEYYmBDuDcqBiBGVYEoBpB8BHRRAfSfZfChCYpCqB7CyCb6CMIgBwEC6ClB4BxDoCVY1CgEb8EfoBpBQrBJ9DS5BVlBvBAPONbrBOtBPjCKT-CpBSTIvBsBxDCjCNXvBpBARELqDhC0CDUJgBrBInCJ3BTTXJ7BlDzBvHhBxCvB9BpBfjB3CVjBT5CAGPhBGjBFTlB9BnCtCFR9BEtCyCvBFVZjBGMPLVjDvC1BEfhBhCXDPUrBFXoBXAjBzC3EnBxBlBfTDnBcrBCjBeRGnBPpBSzBsBJLEjBgBNkBtBWHDfVVNGTHlChCvBKLczCXCsBXDCrBZpCnB_BhBVFlBrBlC7C5CnBEDHpBITOKaVCTTJINNpDtBZAhCUvBaNWfAtB5C7B5BjBP9BBhCjBLQhE9ExClC7BTPbHzBZtBNVpCzBNZXDtBhB5BG1BxCJjB1BhDtC7BhBJpCnBdGvBRfEPuBTAfVNXITsBCOlBBjBRlBTGTrBLDBRvBdJlBfbpE1BWbGzBHV1ChB7BIEORILNPrBadStDL3C7B9DtC7CNjCT1G1B_DbVdnBhCfPOpC3BLAEGJISSHSIEJEFRfN3BzBnBJdnBtBZJTdEJPdNDT1CzBNqBnBTJfRJ_BLvBVxBBLNnBD9DgC_BuBNSCQHWPMBevCmBRQPWL0BpB2BKYzBgBNUlCkBvDYfU7DKbHPGASvBoBXFJGNavBFjBoBDLbCRqBGuBHGHPPDhBcDJjBBTSBMIMpB-BPCDLBUJCnBCPLHEJIJyBdCHWrBgBDMOG0BFFWLIGiBtBWJLhBCXcjCAXYEYTAnBb3BGTOHSBWWCDI7BBeNBPLL1BCFRlBFNJGRpBKUYaOHIpBANUXJVXYPDFRHDPxBPNdXHPWZJbnBNG1CHPHSvBP3BbVlBWnCB5BLPpBOXWJqCBmBrBBTlBQPDRpBhBHNRPiBe-BHShBMrBZnBONQKiBWAfULjBtBnBHXGjCJbRVSwBD-BGgByB0BDSjDHtBNPLANONBXnBXjCCxEZdXHTMVPPlBF7BIzEmDtCctCsCNEXNrBArBOzBkB7C8C9BsEIgBfmGAyD6BqBDUU0BJiBIqBKKeAIOUDOMpBmChBBZTbOHUDkCecYqBNeEoBQWhBiCfkBVDbQHYzCyBNS9BKTUNALUjHsC3BkBzBQTM7BuCtBqBrCapEKlEa5BB9GwBjBmBTNbD3BMnDqC9DuDPYkBYMDJNKCuB0BUGNkBHKtBGxCsCpBGNbiBAOOYLcjBhBD3BMbS1B4ClBoBHWTQ5B2CvD4CzBsC7BiBTYlB8BlCiC3CsDPsBlBmB5ByCNsCGkDoBkETMEyBiBoDcgCuB2BOOwCccWSaJGkBcCapBKZgBTAbQHOEMjCBTIT0BLKnCCxDkBzBsBToBhBALUXDLiBByCHK1BBZUVoBVwDbMXWlBkCJ8BPZXsBZIHMWoCkBcOEIJMKBWXOLF9BQjBDdOfXvCPZQIapBRFRrBVPSrBJxD2BZuBLFhDgBJQLD1BiClC6BvBwDxBqCBqBfElBWXuBlBaNeXGVWdEXNtBpC1BhB1BKfR5BALGpBkCjBarBEbDnBlBVKVjBdVpBGnFtBpCDlCiBrBJXZZCff_CBnClB5CGhCfpBMzCD7DhBXG3CoDtBDbkBhBOvBE_DlBpCexBFjBO7BElBqBdyBdMAQvB6BTiCHxBnBXPaD-BJOnEYFdlBjBRE1BjBjCpDxBDjBTd7ChBbF_BRfVpDPZOASaMoBsBbfDE5BZnBhCZHNL7CGPoCXMTK5BcN4BQaVhBKRDLNvBMPoCFIZDNfT9CNZxEjFpBdvBzBHtB-B7BjCoBVDM8BtDpCTEaOpFjBpBKTPGOHMXTdFtDiB_EkC3CjBHIVPEcd3B3CjCzCLtBd1BA5C7BrBFlBWrBJjCGTKLH3BWTXLCShBqCvCAbkBVUjBBfqBjBctBoBjDF9BoBvCgBAITnBDBPmB3CGzBDXtBjBYN4BjC4BjDY5EHnBb1BlBnBOHOMUcoBeBMeGgCkBkBBjBNrBlBDhBSZLRIVJDVYNASaLUnCvBjBBnBcEGpBGjCJpBGTJEPkBXWjCTtDsCEUaCRsBBeVgCdF3BILPDB7BmCrCcL6BC0Bd5BW7BHJE_E8ERwCPStCBpBPfSvBrBtBJLHMfI5BmBboB_BO3CUnBsC5CW7BErBX9BkBQqCZOCMQKFLZsBlBmBLsBtBkBzCsH_KMHOUaINbvBdAhBsB5B8EnJIDHYgBXMIAXWKURLTEJqBAYLvBCPJBhBiBdBTLaFCALNOlBuCjBqBqE1IY5DQNVLN3CMjCJ_BW9BK5FEH6BCkBN9CARLDfc_C6C1BQdlBeZEZSJHkB1FORmBEGNLNWHMRqE7BMlBTEXctCQ1BJUnBKQEDInBmBIgDhCZDtBS3BLLNDlBfTsBNMOLKcQIdKDI7BmBVuB_BTWXKJHPlBRaEKRQJCFHGHJCZKGOhBELWXOHNEfTT0B5C2CzBQAQfLJHUbM9BPBOTMTBJ1BQAMLTbAXQZRNLXFUHBFNpBgBDhBuBjCJPAVQBmBnBOQmBTWACFlBBEHfCBP8BbWSgBCSHQVOOkBCMFTJDVLLuDZWgB2BgBmCJSOmBFSReJmBBOmBatBkBcUoCQjCcP1BXTZOFmCGKN5BBKDHHXMbFWpBGEMHFhBgBKUDsDvBEQOCHBMJJVQXyBE4BdSGKyBLHLcLDLKgBKGFFVQBOKBNMFmCRYXGUXUAQkBNIuBFMaTGEYJeOkC6BYuCaWNQkBCqCYMDUMEaVcCQqB7BmBAuDWoBUmBLgBMyBkBeAAReUiCI-BLaYiCUgBJqCQIpBeCKRcSuB0CKJIUyFsBBMXUEIcHOLkBIkC6B2BOSUIDqBWYF4DqCuEoBOUiBJeWQJsDQgCPsBGMJSQODFNYLkBGoBJgBYzBUKQFEOCcTQQBdQICLmDPQEDOcYuBUBSZLXQYWMNEKeCqCgBwC6BMCQHuByBFzBgCZBL0DAegBG0BOfMDsD4BIUyC0B0CIMQUAIOUL-CTYYKDLPyChBUUSH6BASTcLgDrDmDlI2DhLyBtFAtB6B3C0BQmBFCNNRKAFN5B9BvB4BZkCmDrNwBlEmB3FsB_BQCFgBKamC8BqC6DIuFO2BQesBwBBmCKYBxBKVDTZbiBKaWLdvBbTTHXBnGZ3DhB9BtCrCDXTLZlBlBVXdfFUlCsBFMCsBiCoBapC7CH3BcTaDERHXOJNTDfWOSZTRBnBPPIJTPCLbFDNSRIbuBTElBJTZFXKDcPHRhBzBlBvBCJ7BNLlCVGJHJfLnBhBJlBBiBHBB5CjBlCDVZPPtBZnBlBdEhCYRBLkBRiB3BMFDfLVfZjCXRNwBPKdDbMdWLkCAkBYUAKKLBBIWUYKQWsBOhBT7BlC5BfxCHnBcvBSTHbjBTDLQRDxBlBCFMEYSaLTnBPWBnBVT0BTWIBMgBRfLGLZRINHNwCAjBFzBb9BCFFUDSTLIZBKObLDWHCTJpBEZHRlBVRcBGSMDIIGRIMeKOFDHebEPJRESLEIIFEjBdYKFLXLIIrBCNOhBEGJPEIdLHHTB2BOcFKbjBCOJAAXFWNJVIPHIDPNLmCQoBbFBhBOhBAjBbpBQjBuBLCXNEEXJIVHMMCWdGGOVURb1BVUAWOFNhBLOVOCclBhBahBIISxBCjBpC3BJLNfJHPhBMFJjBDNjBCPNJVjBPFCSVYLFMCGJVIjBdHnBHIMqBbGFTJABeQCXWXEzCTEXOAEVDvBZ7BxB1BZMNTlCbWZIIkGDeQOHKXFvBhBXFPNCbZPElBuBPCOVHZOPBJpBLEReECPYdIGNeOM0BGUQsCCRCMIwBBCFRBFPPIHNbDmBbhBGCLJKHFTKNACLbGqBlBkCZzCIrDcxBVLQjBJDbMAALBnBchBLNsB7BKKDHMDeAiBSLfsBINHATuBKuBDHNyBHQCIQHSoBHaMJLcT4BEGMIV0BJBkCcPMGLKakBIRBfKQGfGJGIIREMmBIWYeADOOGaAAnBgBAVhBAPYJWbyBcJMWEQLkCJWRIEPiCgBlBwBVIOFWGIlB2BsBxBWAKIBMVOUQoBONc6BuCB0B0BsBPUacIbiBEkBhB8BXKNNHaDMEEMQBwBjBCSOEBGhBeKKoBTMgCMHETGeKDFLIHOBGIHZ4BBKuBKMFKOmBFSaNNNBjBOOFRRJJlBcXELaCBH8BBCURUDWMQWK6CIoBLsBOgCDUKRXVFHGDTZNDbRVEhCRbQHQzBOHHVU9BWAXHTUFPKtBHBAPKVSJLBBhCGHeGjBRHQR5BIDTZBPOBFTJOdhBGJXCDFI7BZrCcfKnBLnBnBTMnB2BQIWuDqBEOUJkBIkBdcDwCaKiCPIHSXEFUS8BmBsCL0BSDOSMBCZWLqCOgCkBmEiBWHkBUoBGmDmCQL-CJ8BVWXqBVyENyBdrBUvBC1DpBVdCXmBvBgBrCqBb6CbgE3BuBLwBIyHvBmE1CwBrBStBWXUA0BiBKDNTMCCFVHPdZVM9BOVWIbhBOhBMtCSJNlBEhDgBrCFnCqBLwBrBsEnB6CBqDXkBGuBFiCZyCxBuH1DiH3B-CsBcYqBKmCTSfYGUgBcMSEQRKCWUGaYeFYGBOVVLAjBV_BTMvBFxBpBfHhBqBpBKlC9BrBEnBPjB3BFZiCjBgFBaoBTQuCWUWW6B0BIuBBKTNhB7BdhBB1B1BuBNwBGaSFXdFLPCbkBJRRjBPP7BbX7BODZ6BVsBQSHVjBIVJnCEFuBGUJ0C3CoE7F6BxE6B9Ha3BY7CmBEFgBMSWIUAkBX2BNkEpDkBJsBpDwCjCkBFUP6E5B6ECUOiDf8DL0BKUQOqC-BqBiBBDmB8BWWXBVORUDmBULTTH3DHTJD7CW9BgBGMRbrBsCjCqBNyCHWQsHdqBMDgBMgBoBqBFQaSHYzBUKcMUaBckBcBgB1BCdNRfCK3BMTgBDekB2CgBhByBDsCImBAnDIRYTEXblCJjCwBpESTYJQEyBqBqBKwCFKLqBJyBFiBIiCsDqBwBIaiB2BkCmBoCMZXvBF3BfRTHjCzBfTpCnCvBzCHhBNLOLDhBjBpB5CeHsBUKDM7BVbCNLDvBUXvBSvBDTqBNWnBpBYELtCIfWbTJTGfsBHXRHMBTKPKEqBJmCB-BpBENAV9B1CfEDHSLX7B5BrBCVXpCS7CPhCCdUjC7BJDqBdaNLFVIhCKPUDgBUVQCKkCIPzCEjCL9CTZrCP_B3CMNfBPUQYNMkBYEQFC5BzBpBLHVwBxEVlHMKS8CFoBGQuCxBWhBhBlCD7BdfvBTJoDLbAzCQrCCzJepDSjBKWPqBOGKYaIHGCeICAToBFUGmBgBadQmCgBWgBFQlCZVLhBcHgB1B4BJlBLSlBoBhBcGYNUMIgBayBnBeCOTWA8BQJIdWBFLJGSjBDU-BGEUPckBqBKRGGGFALJFRMJBQ_CHXRFjBWJADJcXIbVVJfSxBVbSnBmBjBGNoCXoCYFQQKoB9BiBRYG0BF5BpBpBoBRPrBapBA5DoB9BxBBShBSVJtBmBDLTDJEIIRQXORFVIdyBFoBTclBUB4BHOYACSNGVLXMAGYFWMqBJAeKUNUPGGIJAhB1B3BlBX9BbNI0BHOD7BS_B8CrEyCnDwCQgCRgBd4DU4CVqBbkBnBoD_F2C1DuDHqCrB4CzCcHYOZKXYlB8BN2B4B4DNoBMqErBuBRkBd4DNKlBElC7BvBbhBeKCaX-CwC6BKPYFqBO0DW2BJInBFPMbRhD4BjCKAGWEoCVeXUEYbQGDMgBGuBNKwBHa9B4BB8BLSUFGlCuBpBKGGgB0BiBoBEkERYSwBgCRgBHgCrBiCfcFiCPERLLVSFCXdLlB0BM6BLKPALhBQLDJXJdKZfkBRYQGLHXOddRLGHFf6BlBmBTmBYiCRyBWFCGLcD-BdmBIUJONDZlBvBCdYlBAMOsCUNsBWOTMHeLF9CezBd_BFDMKEsBGmB2B6BCvByBVKDUxBSXFDQZOSEiBJeQFgBfMKgBDYYUFWkBuBCQNsBVIjBDLSdOMWbGiBIScVapBQMMuBJQNqBmBcGMSMoCFGVDDKWSCSJOPZlBDGNLTQJBJLFNEVqBLAhBgBJemBPkBhBCgBsCUiBWMYkBLBReKkBkCZATaiBFIMOAF-CfwB_BaWMmEZecJKEuBXWGaFQUNW_BYFYTWAqBgByCkBuBqBWGYFwC5BsBFAGVCeIkBVQGXeLFQiCA0BNmB7BoBbgBdMPDZoBOiBYOaAGaIEuCrB-BHQYWKAcaEUROSWAeeG3BOLDRSRDLSEKHanBAVgBpBgCE6DdUNEoCMOLpBYfVGEHoB1B0BdaZuC5EQLIWWI0DDUKMHWMZQ5CLLOXBHODFJIIQVBLQTNbCFmBNFBcNKKcFIYQWFXJIRWTEToBXJLSAAFKIqBVCPSDLQDWKZQUGHMEIJSeSBkBxBoBXOEFGEWkBaHSW-BcCNMSB8BYgBwBNMqBHJSSAcuBWGPdgCN2BhBFS8BoBP2BNIcgBWKIceIAKHSjBgBCWYKUcqCsBwCIgBTKWbaIEYAQJHNGFDLiC2B-BSiByBOvBXDTlBO7BYBAnCVkBJJKLHNlCJJHCXDKTAJQYGGQtBWIIFEdJlBnB7BKVFZYdIxBBJL2BhBEXVjBAXkBEDsBMTWAFMSEB3BHNLGRjBTHNKESPYRIKdHLhBeJDQlChBrBMTUAmB8BoCiBqDmDeOoCD4BpBmElC0DnBsElC-FjCiDzByCR4BXfWMGuBLFJaBDVnBMmBZcnBTiBuBbGHHLVOUnB0BxCEQOLBNLKIVyBrBoDZwChBsB5B0E3C8F3B0ClBmEb-CFgHmDkBmBOWCMHGjCzCbFrD3BLGDuBSKSYGqBQEGLAQiBiCM4CKO4BSOU6CSiBLaI8FzBsCpBqBvB6ClEa7BBVUhCDhBdvCGnBOdKDUQ2CVyCAUHkBZiCrCuC_DiCnFYhEF5CXrDUSMmBOsCCmCJuBMQT2CTkBCSjBuBduC3B8CjC2CQUmDVWEgBU4BCkBHGJUIGL6BfET9BlGITUKOLL_BMNVfFbdgBBFWjCDVvClGtB1BLlBRnCXzF_BzEChBR1CKpBJrCawBAwBSSGPV3CfRFPM_DT5DEPkChC-BlDG5BPjCJ5DgD_HefoDdwGhF0BVMkDoBuB6DqC0C-ByBO4B6DOOkB6CsBe0CIkBiBgBIgBBsCjBmBbe3BqC_B-BrDGZLrC5BvFD3BNxBpB5BVrCUvFWxBJnCPjBBvBepBHlB5BjBlBDTUB4BNmBNKZANkBpC3B7BHLJLINDHOHBRtBZbNtCHJRKTJPfPcHFAlBXtCUPLfYEyBV0BKPnBMJeIfTNCJQJJ9BOXWZEXOKhBYVhBhBdzBIPeDINYBQZJfhBbgBgBNIHiBrBLdXODFZUfOKHtBjBnCWTYBYfsBQERLLMR8BHgCZYQEVvB3BETSJuBcOEKJhBjB-BZCvBoBNoBWSTuBOELRPQDCVMCciBMFMlBTXJhBKLmCsBiBPoBKIFHVONaKkDIBf2BRZbX1CsCiCcIMFCRVfBRJDIPsBWOmBSMONApBkBcIFFTKNWGgBa0CRoDSkBZkBA4CwB2BMwCJgEnB4GJebKROtCDtB9BjDDxBarBSCiBWe2BoCGKpBR7CMlBYNaSwBGWSSPgBEQfQBUTO3BhBdQDUzBabmJTeMuEGOnBBXJFIfVR7CQZJPdTNTzBTJnCLrCUlBoBhFcjBVpBtBdFpB5BAaRE_BVzDnEOHQCamBoCgBIFJhBXZRjCKDdrBCJcEEVLXRLlB-BVEPSfMCkBZKQWVBV4BZCFSRAXS5BMPHHVLmBJBCRZRHGIMDQMUFIKCLUjBESbZEFWQW9BXNKMKFOUOXArBT9BCDNiBFvBTCTFBLSSkBHMFNNENNFWXNH4BbIWebRvBaEZHCTUEcRWbXRCNWNDfjBWdGhBFbUdSBsBUlBzBRFZad2DCeUYDQTUGMVNEQLIBQ3B3BDMacpBCNQzC1BdD6BkBKWNIGK0BmBBcVKDTXXALRO5BdoBeFyBiByBRATbbBZTCYyBQhBeLDvBlBEZLJYDJRJAVcfSOcJuB7BOBNXFGSzBQBUNDaUJEKIfUJCANPQDIKENQPJEhBNJHiCtBIHJQHDPNJPGOYTWlBUAaVblBJYURoBcRJcKK1BoCLEMzBHAXsBFNTaMlBBhBTCXmBpBEOOHGbFlBcAZHCNiBjBQZmBNFlCWTP7BgBQ1BWTDnBTONiBAenBoCjBeAcQWtCgBbAxBUUhB8C1BFZkBJUzCARfiDHAALJDFORDHUFtBkBbSnBZFpBSfAXXSrBLJDaNOJXnBRCRJLQtBetBUrCJAHOJkBZDZSzBiC3CuBadLHGRWRdMbaXGCRcjCcpBDVPYPGjBEGZxCgB1BjBdAJVLaHARbPBBNVEEZVDVGBKSedBHID3COLJPCTnBwBdSG0BPWXAKNlBxBcCBFnBATKPJINHLUEEHtBbPjBmBCNlBUHlBNOHXPDXVNJfoBFGLVBNPOPSKJZzB_BINVboBMIJTFMJaIMFNNAVRhBOHLDENFCaLFLYPHPfNKVBJQDVzCjBR0BVffpBR6BAOLPbXETVFNIFKDgDgBAHzBrBPlBZNAVPfeItBdLRAvBTJANXbFLGPRZbCPHERZHI9BF_BCHKSBxBUrBRREhBHCLiBFvDbKH3BTyBIWJADxBJDGTNALSA3BPGDjBo8F5vB","ukD7gLNUCOWU7BAjBvB","6_CtgLBYYoBASNEOWEgBMMSDIISeLM0CepBgBIdNAJQEwBHqCHQKEPiBQUZMAcNGBSMsBFOGWFWIIWHLUSkCiBNQSAmCNINHjB7BNFMkBPDHTPN3BCGKWAgBQPaZKOMLGTHJK6BIKKJIfLdGeQlBOMKuBEAGrBImBSPOUKDgBIUMEKLAOTSPRJiBwB0BiBSbEbLISmBQRAxBXoBkBSkBXeQKHmBMYPIWEEMJiBKWLOiBFGIZKHMAoBWKIeOAUyBJOCKKCEcYKHUzB2BgBFyBkBPOIKSBONmCPoBgBVYW8BOIgBCJfiBvBsBRaIMeHmBYGmBeasB2BWTaOYYb8BAauBTIgCSSQPMrCTpBxBIe8B8BZPQiBqBeMDEPY4CCdJdgBJqBaK6BckBbhCEZWHIqBwBoDyBaOaARQCG4BPC9BnCNFYmBCeXwBtBQFUYLwDRUIBUPWhBMVZLcpBYJYREFWWBBINUTLOaRWhC0BnB4BxBGSQZISMGSWENM1BDNLUBNdPONHLQKaNMbHmC2BXECKsBLOMKnBcNgBCcKHOUAEJTnBWBbTHNcAYMGSiBQDKbBsBQIOJUtBOZJrBKLDARXMFKWcNCAQmBOaUKQtBdJCCKYIMYIHDUQHCclBGVWKBIM1BeWVFDELNCPUTIPiBXAGSRBDGIMT4BEkBNONDCwBLLHlBVFVZSsBLWCZPFJ1BA5DDDLKD4BVVItBTfKeZmBI4BKMHuBDDHOQMBOMGJYdDciBNG1BdMUDyBUMNK3BHSWDalBGCQ1BEjBZZOaKHaoBIViB3BPHOWASWxBSjKJMOAQhBCyBOWXSQKYKDKvBmBS2BF2BYDRWECgBWKFMMBBQ0BerBQGMtBiBnCJrCbLKuEyBIqBSNMejCHiBcCQMBDNkBHBQNCBSVIwBaFISYCaPCMOLcxC3BeeIQLAoB2BJEASLCkBcHKHJNMGOdhBAWMUMAMYMJGWWabJYiBDKRDVdDabAFdUEjC_BHOGMOSeKJOEYDGnBVESNFgE-DBGfRxB7B9BrBMYuBgBiBsBkBeFGUCMUJAIMfAfNYmBAGPAYabkBFdHGJFMSHSKMLG4BEiBqCNDIORWWSVQEQnBCDUSMJQIIhBaFQOcLOCuBaqBWOU4BXDDLLYdHSSNQBOUqBLkBEmBJ-BMMQNESFIVFXOMiBA6BLKVJXUJgBB-BNEfqDP0EtBsCXiCJQfPOvBJHjBMJNFEbTZiBHLCfrBgBDYXXPCPiBhBBMFPdbcTGTLdIJXTIKYxBNVMbACOJGdVXCRUAaMGkBkCXcFNPMdDELLbJMFLjBSnB8BdWHiBZUPeLkBA2CqByBGmBuBiCHgBlBuBnBgC5BE3BbdFbOdDrCMXalBC7BoBxBEzCbrBDZNXQVDbKBPOdkBMSNBRMGlB3CEb0BzBKVBdXdRCFPTBHNMDCTHlB1BrBlB_CPNLhBxB9B1BlEZXiDmBee0BNGlBVLb5BrBfLTQfcL8BUaLUtBAjBjB5CjCEZbHdZfJfAdfVfnB3BZJvChBXbrBKNRhBDhBXBUVZFRNaFdFYfBVRdREJJclBXAQPRpBHBPaLuCDPREGXTFA_BQVPLKFNLGNBnCJFBOJERvBERgBDGNlBItBPCQVBAVwB1BJHRGftBNBWRFTGHaJHLKLNHcrCJpBKPDLKBGPEhCQDGPRHVjCiBbFLdSjBABOTEtB0BZFISPDBfQvBkBxBFFGJWPHLJERcR1BA4BL4BZmBfcUlBAFTKHNIPWFLRAVHAPkBLCkB3CpBkCLIZFHYFFF_BWDDRUXPLJVGpBOVHADxBXlBEZTJYvCAfPRBzBVHTTGLeVbBDLiB_B6BTQIUgCQYEFf5CZN9BCBXODNPAdTOISFSHAPdGmBdGENTZXJDAEeNIFxBXQDQHBJVJAD3BPgBCtBQnBTTPaLHN1BGVdbY3BEDEIFoBGGKLCZRpBC7BNlBF1BHMPlBW_CUVcqDSjDJnBVNJUTFLMdAXeKOFoBKoCQeUMOwBHiBXeZUVDFNC3BNxCRTLAdZLCFMOWuBYKOGqBDkCHIrBdNA8B-CyBWPoCgBqBTwBvBTCoBPQHoCJFIkCRxBDkCPjCFsBIWJWfQLFWTCVvBeTNIkBJUZOxBAPFMHCPb1BHBDSfzBBoBFFRxBATNObFmBqBOiBiBUBcHNJOLAOYrBMIMPGvBFYafCBOXPLEFMUFHSdCJNNqBUGgBNgBKnBkBUFAGvBwBrDDDQkBMMFdR0BOAQNK5BI4BBIMDGpC-BTDHMbTQaAcRqBpCgCVqBfOPcNNfwBFgBTFJELLBYZAbcXIOGhBgCNTXmBhBJLZaRV3BLAI2BHQjBgBKORKnDSPJBUPFFaPVBa3CD5BRHTjBYHRhBKFcfKBhBqBhBOMQjB1BevBOevBFDnBuBErBTSbTgBPmBASP1BCfnBLDM4BjBAFNGvBT8BsBwBJIjCJnBxBSHQnBkBDJFMPyC1BTA5BoBVtBMZSMITJLfGAiCdAbRtBL5C7BdFnBlBRFNZH5BnCNHbhBBZZENhB7BjBzDYXGrCUTL5BiBuBEPfpBKJKGFLZDQnBoC6BJ0BEuBO1BmBDCXQAcSWoB2B0B-BKxBNXdCZepBiBRoGzBCF_DSZQ_BM9BwCX1BERgBLRXhBEZrBKhBuDhB1BDcxB0BtBkBLkBf-BBAFhCArCuBRFLdmCBDPLTNaJPLSNBNfJYTFYrBgCxBEMelC0Cf2BFRLrCMdWRCWnBSpCJEb4CpBuC7BwBRXCMJMKUfUPpBCnB8DVVNlBO3BFlB5BPMMcFcVQLFFRFkBXSoBPWAeqBCerBCLKPFNadOSjBXrCLGKOLmCdgBNAPbE3CNYHoCJJFhDHED0BPIXpCNFDpCIJUARTSJiB7BUPSAKwBIjBJdsB7BEqBN-BAqBRaPCBiBwBbOzBHRWzBmCQFyBSBIfKHqBCARpBMRNiBtBgBFKXMSYKYHoCxBMTiBHKLfIvDmCRBLRUnCPQLsBlBQxB5BEZRSJAFLuBXAXQRoBPyBFGRNPezBoBb4CVAHJCDfZgBrBOHxCeNgB1BBTiBLaXKVqBRcjBgBAcQhBsCCWVmBPyDEwBGpCchCDdoBhDWNYnBYX-BN8BOOX7CD4BlCNBhBeZsBlBO1BuBVBFJGRqBtBTEnBqB1CgBhBeLBTVRzBCaU6BTFfMeOXqBISJcPIdXREpB0CJINDDMG4BJ4BPORCENHDJeFDNNJbERoBBKZhBIHTOXHnBoBbxBONMDYXIVVQLDXiCVxBBSjBHATcwBlDYLIRbOPWBR3BkEpBmBNkBZXKLbTWV5BCqBtB7BPChBaBlBdSfoBEOHRfGRJVCNgBfmC4CqBUkBLANaTELEpDSvBJJQrBTMTBQrBHDnB0BXBH-BlBKhCsBfN3BzCeQcgBXzBflBcIHTnBRRjBZTaFeeYGaeuBWKIAiBOgBKGFZiBiBZrBEHYUHjBPNFZfDRPBJYTeJDXILiBLcGSJXJDJMLJChCgBRoBXCVJFZDWNQFNIFdBHJV_COLcQB2BIKEhCURARbSbLE5BaVcBqCuB2BIEcIJAlBeVwBSNbgBCsBTGIFkBeXFNQHoCIeFkCeCgBLKOBSPUCEKPmBICIACXelBuBRc9BUQwCUMsBmBEWoC9B-BoBXmBEgBiBL6BYdEvBdNfvCDlBaJwBBYZkBKcYcElBlBGHqBjBiCBWHSVpBQ7CKLFH_BJLCRSPMtBoBzBePQZjBW_B-BjBHUeBOdsBYiBIyBQOXYnBTXMJW3BMZQNXmBnBvBQjBR9BPrBbgCpDKnBFLtBuDRMPVLSO6BfDOOCoBfchCLhBXJfVWXIZBVNeTENpBc7BKJJCbPkBzCM9BwBTBRPNdRQbCNVGJYAbNPIbLFFIVaEsBYBTOChBjB9BANHcHGJXIJTNEMT0BZcBKXKBgBUOgCKNFrBZdyCLyCKNNTDnFKvBaVVAbUVGaKfSDBLTKzBBwBVuBDKR2BYMLsCkBMFDHmBJWVcCOaOGAFfnBlBCbaxBIHHCRRHvBEtBdPNCZaIkCBAH3CjByCGLKmBEMFhCbgBXXAXKvDNJlBOPBRMHFLIFcBcgBSFPZcL1BEILoCjBMHFHkBBTJAJiBlBOD2DeakBrBKJQyBN4CDV-CUZQ3BIBqB0BkBOxBhCiDGoBcmBEUHgBxBgBAuBeUdVEdNHLzBOVmBNI7CflCEXTfBdNlBWdfAF4CBMJlEP1BNbKJL_BUjBDPOXTWvBGDGQOLKOiBlBEVmBIFLRDPdjBhBpBHFLOFRVCbIHUECNOFmBqBDeSc2BsBCyBiB_BYMJT7BVLNQtBOLmCcOoBkBgBfzBCXGHsBAeRUMIaDoBf8BFcqB7BKtBkBmBCcgBJkBCiCWAFzDrBpBlCVNAX6BWdNRZQduBjBiDnBe0CaekBoCAeLacXDV9BrEJvBGTqBJaqBHxBoChBQQ2BQF6BuBsCEoCbyBEgBOMOAyBVUONZzBYVLBNevBBrCkBJoBcgBZMAqBuBPlBfX3BI5BRbTPnBaFvBnCnBLOLpBA3CmBjBEPFVbZGHHyBHuBX-CMAH","_lIh-DrB-BLNTGcYEcJKmBUJOfbvBUDIYwBaUNuBIsBFOO2Bd2CUyBdcZmBCGrBkBVmBAUxB8BTqDnDkDR2BJNnBLGNTIQeDUQIESYZNWc4BlBuBPHOVZMVFMBLJ9BMbbjBTvBHSNMXRQVFHYMDLUGIpCoBFHgBdBjBRjBFnBAgCLcMIpBcvBDaZRJHEEOVJXQbLnDNtCUDTJCVOAOODaWXSLeZInBHNY1BVFXToBfISWHIjCIJIIOJEhCA5BLAJQFBLiBJLJOVNElBPBJrCBwBgBPYaIHKGIPCSENQAOhBelBEPKHRNFGSNMARHJZFEKaEAGfgBDiBNhBjBD9BVOQSEJMKILIBSZDHPtBRbeXEDIXftBAXREOFIRIZHBQXMTFARnBSZDYRPEINePBHvBaDJObTRHCCK3BCJOfEHBJZnBYEIjCGKVHN8BXiBBqBZuBLXJzDYhBFmBLMLiDTKJuCDSdZBPNERPRBmBxBSpEJhBIJMxBItBPZKKX0BDCXPFKHuBGePCHVFOL4BLLQUBMTkBOJTyBdmBE0BJCHlBD9BGVMZDCITGFBIPFBxCWLJ7BWGJpBlBWBKRDXRPlCmBMvBXJMXFHwCAENLbJDgBJBNyCN0BCaFSZEYOGa3BMO6BMHPUFnDVCSJMBVNHpDDJVPGPTPGOQtBXEMtBALTCfSHBNgBHHKWQOrBaAgBV6BAGIPkBkBGkBRKPHTYKJuBcWmBOeNEQoBEFJ5BdATOOIBJPUAK5BxBvByDHeRiBSDRRFQpBURSBoCiBUH4CW-DPCKUGeVwDM1BhBjBDNHOhBFNUTvBOdmB9ByB5BDTOXNiBPEL7BIbFnBhBDbRDIaxCKLU7DLmBReAkEnCBLWH0BEQpBaRWlBqBVKP9BV-BtBDF-C_CMBmBwBkBFKKELXdgBCeaPbQKOFESQQDfqBZtCVuBALPcDCFnBPdCpFdZIhBFTjBOLBLHBPgBRKFNQTInBMFIIMLNZcJjBDAcRMFLQdDN_B2BjBCNXXAFHQb8BNPJQPNAXOHNYRVGLHNeVCbHPhBhBFFJRAYXmBMKFJbeSIHtBXLvBXHOFiBOCRWGWOGSWLdnB6BOkBFUQ-BYFLjBF1BzBEnBYpBAPiCFQOiDIXXqBhBLHSVLEzCd3COJVadEdaAYaDUKEIZHTHBAMDDAlBNHDVIZUHDJcVXFbgBNBJNDXsBAPZALMKPjBMKKJdjBJGASRDCUZAEgBPCIYZHCZkB3BWRPDJNKCUZuBTGaYISSfYTTHQgBaaPEXUNiBeJbUEfTBXiBFiBc0CeWBMQmBSeLeUEaQBCIJWKINUWoBBeQzBaJiBvBuBQKBkBiBYGYFMOgBCMKCcWkBgBCRXDRVNUT8BWLVfPGPOQMDBHRPxBLERuDjBOlBGagBJ0BCqBJCFPDJPgBPERcNEVQQQfBHVKjBBhBOMTJL7CuBQRcHBVNGITRILUJdfCHKNLlBJDVtBbMPHLYHQT4BR4CgBfVFLIBWGOaSGRhBrBfqBVGMkBGiBUVbMRcIHXRHHQNDLhBBRIDMOeDVXLhBMDKIMVOBUTAaGEOTCpBgBpBgBUkBDPecV0BRSXMCKMhBaYFEIWDBeWFXUUGQTFtBqBbTyBEOQBWYEgBLccjBA3BHPFqBHBZhBEJUdSIeLOEKeLoBSSK8BNU3BYBGmBIHSjBQfekE9BGZHJQnBbnCYdEfWMIDALcWiBRMaNDIKUKMDjB3BETRXIDuC4Bc8BkCyBMBEOFSxBItCenBmBVgBqBEiBYYBYPKZYXSxBiBagCM-BNkBGqBVmBWWHMGwBqBqBDSIeqBJ6BReCKmBST8BaQQgBEcSkBAwBiBqBb9BKNOIUiBAcHYXc_BKbWZeGYqBd0BPYQ-BCQYA2BMcDwBMeZwBFeRQGMXMT9BcrBCvBhB5BZNDWJMoBaXGOKDyBbyBdSoCNKUBiBboBTOLBPUHRbHjCCP8BXuB1CqBbFFNOBpBXBRjBTFGoB-BSKKUZaJAZXhChBEMVgBL4BYekBONkBMaNKHWJqCWgCkBqB","zrG9hGmBI4F7BOQQEEMHgBRUMCCUOO2BSgBuBpBkBlBGhBQVDbTjBDnC2BTEZwBrBAxBQlBDpClBrBHnCjCgBqBMoBQEMUoBAwCoBkBCMS4CWQYoCHiBbMABTaT8CQckBJSaKMJ2CyCwCgBCWUWYqC0B-CW8BSHOYLEiBGeeDSGOHKMOFMKYR-CI8BJaSwCJgBgByEUiBD2BUuEOagBYLIIiBVWKGGDIMMbOW4EwCoD6CQcBYgBuBGmCMOFMMUsBiBEkBKQ8BiBQUvBUjBwBUyD2D0HEeNeLISnBFHpBdrBMXHpClDVHlCO5BDPTdHxBWQOKLeDqBkBaL-CDOImB0CqBsBYKiCwCcQIiBUUDGSkBcoEBoCTyBZGnCyBxB4BhBSJWyBEgBegB-BqBAciBATmBnBa_BedaJ4BCDFMBgBOuBGkCgBYHXPgF8B8BoB4D0DYqBQgDJyCKqB_BqEhBsBF-BlBkD1BYHHfsB3BwBdxB1BlBakBeMBWjBAVPzBGmDaMFDQvBoBiBQONJe_BqB5BGNHX5BNarBWJeVKjBJnBMaOEOSLwCTIIHYEaNkBNIWKRWdW7BW_BPvBSHH1BETgBZIkBBOPmBD0CYOctBDTOTCJGKSoCSDXEHMCOyB0DcmCLyFEMKJgBJMXAK-CJiBdqB3BSXAbSvBBjBYnBuBC6BVGpCjBXE7BuBXIzEQ7B4BvCVNNtEjChBCTLpCQ9CN_CSLJJIBaLE5BtBCNaNTVNEGLJFrBHbyBNAJNanB1BHUaDaPEpCjCRb_BxBiC8CAY5BCGMvBITFZiBlCdtBKtBNxBYBTnBLFRdecHOgBaIBWKIXUAO3BDvBdhErBVERYFSSSBKRYChBHXlDrD3CzB3BAVKfLnBSVJ1BGZerBKZPPvBGgChBeToBA2BZAPSAOiBKAGJSNGHUFEPNHShBOV0BCWrBEbPJInCrDLDlBQLHFHELVPBPKNZDHNFfYfLCJFJOLAGWJOhBFIOgBCKMVGaMLKBSJBPhBrBTZBjCUlDHFZpBKAUPMBURYbH7BSnBqBBrBPFNeKQVGHSXIcMEafkBbBhBmBVdBtBZzB3C1BbIBcTQ7BCTLAbOHBhBYXmDbMCYckBhBqBBuC1BgBJGrB-BNevCWPcHAmBKDmBUhBrBGdoCKgBlBCXOCuBZQXmBVWbMrCe9BGlBwBKUSgBIUDgCxBNlCWEGRFTsBHsFOqBFiCgBsBGiCcYa2FMQHFSGIShBCvCQEGVUTFJOJQGwChCuBFsCzCQHSf8BxBiBHQPFTPYhBEbcjBQzCmC1CWtBFNTZY1BUbePCEURcRHpBKtEtBtBnCRCTVFhCjB9BpCCHMIcVDHGHNNIZNbQPJDKrBXBNMFAhBSBQPEUoCBSbVGvBbzBCJHZvBgBIGHZLGpBVWNPJAGYTI7BRnBATKd2BJJPK3BJzBexBjBIHDRZLHNEFoBOALcMmCNMGLXCVMPWBCF_BGQQFMGILQ3BAnCZJCCQPEEPfdUCYPmBJGjCtBdzBCKDMnBeCUNwBDULSpBYEeYcABNoBUIbiBHoBjBWUEZWFoCOqCrBmBDqCpB8BhCyBlDGjBUKoBPCFNBrBEb9BSnBiBjBqBVhBEd3BHfUNEzBmBRFHNIFLPIrBN7BOlBHtBcNUCUPKjBffKbJZOHHWf6ClCoBHmD3BWlCIACM8C3CgBHcK2BTuCJPtBgBYWCWiB8BKiEfWC-CiDOaGhBjBhDCNqCXKCKSQ2CgBkBQEKLgBIQFGXYHhBAVSrBRPRXrBjB5E4BrCsC7BrBHRLJXQ3DYRyBJUKSPDLUNGNjBGFdkBjBSDWbThCaLMdPUvBYXYbHBvBHNFCP0BlBoBNGFgBRhBXRMnBFNSBQnCNMHmBlBElB1CG3BLJJnB9B1DepBahCoB_BYHSTGdoBlCYNQScHbVYRiBDqBc2BJhBFaLKGAFJHvBE7EnBVNPKRTXiDjCLNSjBNBKHLIHEGBNPQAMJGOUvCgBXAPDDNIZDPPQDcTAVVLfMhBXQPAnBdHlBHDRgBCUCUWMCUJUEOHKBkBVQjBZRDjBpCzCjCDZbLlBUTYK-CMOF0BpBhBM7BPHBhBvBvCHbDhBMhCINYBILOsBFwBUYQNN7CqB_C0C3BkB5CkBbUjB2BTYlBHnBPJMLDnB3BpBGNrB5BkBjBC5BQ1CWTaD6BiBuCcOFlCdRRRjBZVH5BHBDaS4BNGVJIlCctBuBvBEP_BoCLJCvBNECuCNWF4BbLOkBpBgCNIVRAjCPxBJGOiCFahBlBAdpB8BI6BtBjBHnBSvBBhB4C7C2BRqBzB4BTOTfUtBIfqBhCczB2BRCTiBdHBPT-BMKEyBFKGIHEUkBIuBFMhBKbUb2BNGBgBKSTQASTaFcvBqBQWKgBHM3BiBdJnBEJPMrCuBhBK5BMXDTmB7BCfgBPgBrBsBTiBrBzC4BHBGJVXCrBiChC5BgBFb0C7CdEFQZURkBDHMhBwC3CUOFnBiBtBNCnBeoB7BBLmBTHLpBKYhCSRWIaDrBJ2B9BkCCkBSQA4BrBkBrBzCsClCXPIHpBbaDHexBKOUKgCbjCQRPkBvBmBbFP0BNeOyCPzCCfZqCrC_BmBZmBlBKdcXGJQRGnC-BpBUFRfbQbZUbL5BpCCVmBBoBiBEFJb6BVyBc0BBtBDxBhBrCUZRhBDfRhBKZVAdgBPqCIiBLuBsBCTLPWKUHUKfXDX6BBoBPNFTQHBRJcXTHtBAVLiBCHVkB7BqBRMGauBqBEaLzBAXVIVJJTCNPDHKLkBfUEQFkBiBqCKFN7BAPbjBTDJkBtBDPkBVSAkByBUBTTPdkBdJHXUlBKhBTfAANSZaNGOMA6BNYNKXHD3BqBhBPSJBZxBqBnBCJHAjBQnBTNAlBY1BICARSA-BuCBRgCKEFfXjBILXIJNFNvBRLQtBeDQSMNRZjBPMvCYZkBGKKF-BGSOGDVSMIpBVtBGHDHYXKOQEFWaiBOGQjBMHwB0BgBUlB1BdXEPIGGJamBUBWUgBiBQiBDhBxB3BQJAVlBbNbJDBPZHKRJdMJQIGaMFSIOLAfIDHHcFCFVFNZGRJFNlBENqBcmBJSMYNYYeGcgBRdcFjBNVGdvBJtBKCARQhBiBgBUENTANTCILHHeJWUpB1BEPqBZgBlCiCiBGqBLeQLS3BQecaHUZSfuByC1BWnBMBkBUSUBUtB8BSJSZyBdSBcYDHQNSIQNgBKcZIYwBOqBC4BXyBFYKHEKOoBDkBSKPXjBWPGEEYgCAWWuBCOKVsBvB8BAYcMDStCmDTSzCWpCqC1DiClBKbmBnCaHWDNdRASaQKWRiBZJTOxBblBCjBvBc6BSIeFWeICAPqBiBePOIGMHKOIUFsBjBIKJWxDkDPDIVJNRCxBc7BDJW5BkBLUYFebkCduBYuBRLa1BuBEOfCJSjBJBGYKZgBYK2CpBRd2DQyCnBcBLQaGFZiBMSLMdOGaH6BOeeuCkB-BTqCMKQkBB0BWGOOJcSGFMIUJMKUPkBY0BR0BKIaUBmBkCCwCOcJMIInBkBNcnC4B9B4DHiBIQzCqDLgBCeViB5B4B7BiBT0BXeAYVc7BgBJSfMRaRHxEDnBQ7BqBVGRL","ihK-qJUoBD2BLaZUVEdlBNHZcOMTMxBpBGNjBhBbDdMAdVFOfZpBVFJEIKRASxBHJPaLCCRJCIffJlBEaXZpB3CaxBDhBO7BBpBOfrBNIWtBFZRVLJlCLLbhBRHPxBTxBnB9CtBrBJxBMZTxBFFMaIDSzCaNMBb8D3CETcLAdUTwBLuBhBaDuBQQkBeGekCcc2CeCQIFqBMoBNciBuCSiCAMDKPQEuBJ-BORSGiB2C0BNSHeEgBSWLGWYKkBiBgBK6B8BcQUiBJWKoBAqCf","snLioIDcpBCPLDpBfVhBS-CiCESPM_BY7BAvBNtCGhCpBwBXOdYJkBxBLNnBBXKrBiDTS_DTrBXGlBJDGdgBpBQOiCREVMKUVsBVELNjBmEdBUwBOL0BiBWgBGiBiBcMHIEGUYMBES","2xF_qJkBlCQCAUnBsCIUHIKGKmBLcdmBOKHcTKRdPuBDTHEDJEbVoBZOLzCZPWT0BLAFxCGEhCMDFiBGCsBPUT","2-LugCYZ_CgFvB-BnBgBkBlBCTgBX","2mMspLICHIMYhBOzByBRHFHa1BUC","-oMksKaGKLGUNSbETVANJBTWTRDhBKMcZMEOWMC","-uJgkKrBQGQHKzCgB4B7B0Cb","2sJ04JNqBAeZSVHEVZLLd","7kBwrJBwCXEdzBEN","6xL-2G2CBIOtBedgBxBJBTLJIVIK","0-Dm6FGMXc3BYnBBOHANZRcRyBJSGBI","2gE8yFxDlBDRMHyBGEOSDqBkB","u5Cm1EGQNExBvBAFSGTVVLJMNFKZXtBL1BqBaDUQ2B","32G45CxBLzBvBrBDZpBwBAGKFKRJGUyBDJKKG6BU","5kH2gCYWFqBVxBNNRGR_BiBEWM","h0Hq0BSCBW9BJbNJJB3BOHiBa","37EhwBAYNE_BLRRJXKVMFgCgB","xoH93FFkCLEDZZjBB1BPVArBQDkBsBBUKM","tgIhtHoBiBfEEOQGAOpBCpBlBCZURWK","vvH3kHW5CGNYDFZMBIIBTKOfiCAgChBM","h6FntIdfAPYPMEGOiBGNODa","k2DtmJW0BtCtBX5DMAMkBUSGKZJkBiCMI","vlCrnJaiB2BYQcBuBfOBXINbTGLFCDXTCFH","twB56KMMFG_BEfFZhBsCBYU","2yN-pBaJKIFOjImBGH-CJ4BZWIkBX","0_F5qIBePDZQZHTSNBVnBMV8BAeL","uuDjgII8DRPPlBEhD","_hC15IGwBVeTVNdShBGqBKHN7BGAQmB","tgCnwKGUT2BHIZJFPIFGICRZfCZmBcKL","04L06JamBPMRBGTXKFXfNFJWVgBGAW","74B_iImBQVetBKLPMjB","kW8hOkD2CjC6BJmBAfLEnByCLNEdnBlBNDTcNERNJnBAXQZJhCcJ-CO","urMomLGeTBPMJUCYIHBIPWAPZDPPINFJKFR7BnBZEjBSTAvBOZPpCOJGGUdKEFqBQsBZsCEe8ByBHY","-oDymMCkBJFNiBtCPfPbbJ_BLXoBTTUmCGwBaGaaI","upJokLYadYIiCbCPMDLdHBJNCTVFnCTjBQzBIJIE0B8B","wxLorKeKgBaFIJJRSdILgBGWTMNBfZHpBKEKHmBQOVUAGFPJCLXHAF","omKkxKmBZKKIiCjBWzCSZQHpBINLDOhBYOIDOYoBBGDLTXBRTGL","4jM2_JkBAOO7C6BtBmCfGbFjBcHOKSJQKWnBPJ1BICMTWGmBpC-B_BuChB","-mL6kK-BevBMxB4BVwBxCqBRTMCMRyBLIbHGHNwC_BRN","s2KglKRoBhBkBZCnBPBrBadPBIP2BxBFSaEINHLSDJ8BEMMEHI","k7K6_JgBMUeOwDJwB_B8BbnBZLNpBlBjBUJ8BvCIZ","-2Ks6JhCUGvBPFANWXcgBIZ2BSBQhBQ","kwK63JjCpBlBLPhBwBJMEDOWIYLWQIP8BIBGSWT4B","2_Jo4JAcpB4CLONBNxCOlBKCIPLDmBN","kqLovJ9BgDjCepBqB5BQDdyB7C2CNkBZOZ4BV","m5L2pJIYpBK5BoBZmBzBIbhBpBLfQTcJDFKZ1BGTgBRGTiDpBaBkDiBAJXVWAKNEK0BBTQQc","yyHqiK0BaMahBRrBBdiBIqBVG5ChCDPhCzBAfFDmBhCSCe0BcOWHeGcQ","ksK-yJRwBESjBXXnBTArBlBJKHXPNfVNQBRdZIDFZ2BpBKCEQcGUoBUG4BLIGDyBiBUHIDgBYA","14FyvJKSDSnBApBhBjBaTCO1BHHOPMEMVgB6BaS","koHqrJf6BDtDQ1CYrBaXaUMkBIuBRoBIGIXGoCPHIQLDBSVACWLBBNNA","u_Jo3IGUNQfELPRQAQdZaRRbFINJNKZZBGNJLIBPOPJlBETOH2BYMIMyByBU","x2FwkJG6BVGPcZOXgBnBWHLVQP0BVBPdXCPRRObbOxBDLOHsBCC5BwBhBgBCkBPiBASJsBU","25Gi2IiB6BFOtCThBTdAIPhBHAGTdbnC7BhBZrBbDLlBJKFXPDWrB4CTiBX-BeIHDuB5BoBAWQKHO8BQAUPCoByDmCU","4oKuyHMgBbcFUGWXQOENaMGFKYeHIAUnBJHRnBRWfXVfeUCROFcIHIIUaDGxBBMfFHPWLPvBcKTNDBLGFFLGVRTHfJHgCZSKsBVcKWemBhBOnBsBV","g0K0sHhD4B5BWpCJKhBoBxBoD3BiBMG4BgBN","2rKmmH_BuBPCrCjBTT-BrBUBkCKWU","02J-hHGUOACSJGAMUyBRDhC6BXTHCNTxBFHXGvBQjBoBzBgCGMUgBO","-I0lGF8BZWYUEQJMDHRDLXRLHAFSHNXONLJU1BBZRDXUXgBFcMcADFINkBADOQEqB7B","8wEy7FwBmBDGNDpBK7BFnDiBpDPXELFqBhBxBHMJuBBkCUmEf0BM","knEk4FnCJ9DjBqBPEGKLWDoBWSBrBfcBOKWHcEYWDGcO4CLWKwCG4CHaI","qjEg0FhClBOGIHDJMHThBMBgBI-DFwCOHGWBqBaZmBrEW","moD0kFEKPIhBXHCsBcBOvBhB3B_Bb1BfR5B1BNd6BmBMWaMIFDMQGOoBgBeQEWe","mhD20ErDhETlBsC2CaQDZOBqBeagBYGYkBrBNENbLnBLkBW6BoCgBSVRRhBcMqD8CKILEtBXiBYIKNAKM5BNccnBTJLINNPQNVJVITdvCxB","m9CqtEKSjBDbbgBEFRSKbnBaEFLWGFY2BoBUcAe","64CixESQLOZAddXrBAlBTHFvBVPLzBNLEfmBeSBBtBKKEFXZZ7BpBvBMrBSNWQC4BSwBWiBeMGKLsBQoDHGOcC0BemB","m8C2oExBXH7BJIIMhCDfPXbWNIZgBFFLKTEtBJNIJeIHAAGcwBPIeIOFEiCUMcBAaoBgBMYTINFHGGS","j3GigDUUEQfmCJFL5B5B7CGPL1BkBSkBqBQBIM","z4G6CgBcCWNiBnBRTVVUPNTCIhCgBKUHUQ","zgGthBJMdGVQJkB_BIRHzCzCbFTIqBlB0BPFMOA0BjBuD0B","9lDzyBgBSFWnCMdRHXnBfXSjBFFJEdUJyBDkCMUM","z0Cz4CKCLY3BgCRERJJVSvBoBpBetBSIIqB","_gKr4ESACMTsBNIVjBTFIvBxBHvBZCFYEWVGIKDIQoBHsBMMiBJD","3rHxnETCTXjBQLFuB9BWhCaFoBdyBnC0BXoBFIGX2BEeOKEUjBoBTIAYhDiCVEPc","mVh6DhCJJGGEhBAHfhBEDJHEMvBUTYFsBUSQ","la_nEQSaGuDDLK_BDdQjBAPLTMNsDGjEuB9DWZYOjBEOCEMhBkB","O_oESmC3BQnBTONuBaXbdJPMTARNJ5BiBgBKBBTbZGNnBEXHBHORZEHLsBToBAekB2BW","2NlsEkBtCKEVuDjB0CvBkFDKTGR9BddUDWnBWCDTRAGTwClD","uxCvwECmBRmBGYTYtBFnDjBrBfHJEtDWrCyByBoBaYBOYmCiB","prH7vFAoBtBKvBThBnBCpBKPNnBIxBcfiBJANsBaOcEiCHKQaBUREAMWQ","r4Hj5FFqBTQBHnBYpBDJUhBOJHEnBsBRHpBVPGNqBdjBNnBuBvBiBNBDJObFHmBnBNPMHSlB-BXGGRgBIcCXOR8CvBGONwDSkBHU","-IviFDrBZTCVMTS2BYOBkBIMORCGTeH-BPQPFNTDfCR","_zH5hG8C3BKGDgBfapD2EhBSRsBNGTFNNBXQlCsBVoBAUJvBDDPKRmBjB","yR_qGOSDQVFjBKMUAOduBNEXfdJPRsBjB","riI1pHoC-BpB2BrBPiBgBHyBFIPJRDBGgBIWkBNIjBPRGJdGtCPVwB5BDlCoBJiBoBPDAGcgBNEHHjB1BLE","59HlxH0BUCMVUZlBTFGMFOSIAUWALS3BEFTdMAGuCQCKPUlBBdNLhBOBzBlBPIdfuBzBKIgBCPKGMyBjBNUWQKEFNwBLES","1-FvkI2BDNQhCFXnCCRVDMbMHaDkBkBSqBHKOQ","n2F_nIHkBhBIVYpBdPzBXOZHEONDJMlBHLhBYrBDfJGASPDCgBRWNJJXBfSdEnBQXWJsBEYaSAOULEeeFGEGfERYTKGIYKaTOUUHOUKDFSwBDBQdQQYKAFZ","52FzuIUEGrBOBFMMCEMTaBaIOZABVLH","94FhxIV9BeGYTIKJUNEmBWGeOICMHBTQKVbjBLDCUDFJI","upF9oJUvBKGGUHYNM","8nF7rJ0BDiBIKSHKLFdYFAELFHLBPESBFSlBDBb","krFrsJZBOZUJCMgBEGIhBgBLCGZ","nkC98ITDLtBDWJFVtBCNYDMKIXHGTXEtBJpBMLwByDHgBNBWoB","k8E3uJjBHCTThBKBeiB","g9EzwJYAKMHAEeLGGOXLTlBJODDBbIFSB","k7E_wJjBnBQdSaBcMO","52E1zJEaHSZbOsBLGLHUkBHUHACuBXFFJDUNDLhBIzCGROBAcMGEpCQhBISGJcE","h1EtzJnBJEfGIEHAXOLBbkBjBCURcMFYpBUQCSLEMIXQASHAGOXUIgBLG","l_Gx1K5BvDGVPnBD7BaLMINKQKZSmBEISYKIMHSVTJEOeSECMHMQODGdEPFIaQJQGFKIGCe","17GrhLP2BRQTpCtBbDhCwBUOaeQ","jkHprLAnBmBaWRgBBFMWWGWeOGOVcdHHEMKhBMILFfHEISFI7BtBCFmBI","wgNsrBgCKtIQlDHvBfZvBMAmB4BuBU","giGz-HLenBDXO1CtBBTaHCdQT0BCeQIgB","8zF7mJCSNqBLRALMHNF","4rFppJGGFSROIOTCAjB","8pFrtJpBUPFCHmBRMD","i-HrlKLANZGfOCOgB","0WksNSN2CAGKnBkB3BV","yoK2nMOalBBhBVgBRaA","0vJ2tLyBcIgBfV","qkLy1KWXmCUDOXHZOVC","uxKuyKQWdC7BdJNUD","m2K4uKAMbwBVaTCQ7BaX","iqKsvKMONSfXIN","4oKouKRwBdDLTGRSNSGKH","66KwqKMZUPGgBbQ","0-KmoKYdcMFMLE","yyK4oKrBZFPOZYLHgC","2hLqhKVRkBTIe","qlJ4nKkBQCSFEPAdX","gsJ6-JKOaMdQfDYV","wyBuuKeHoBSHMfJJG","otD29JaaKWNMbZ","6rDs8JGdKFYBASQMRGMaNC","8qD66JZHXRQLkBAIK","i0K04IcUBsBdIFZfdQCGLQC","4iJ-yITGBNUPOfIFaMIOBSLFNkB","47G07ImBeMUfDbnB","mjKshIAWb4BT9BOZ","m3Ky0HK0B5BNRNQNoBB","6S8yGQoBJMnBpBMX","itEqhGMSRWLETJNMRPINNCQP","xDy_FUaHSNONCJTOf","4oDwlFmC4BkBgB5BX3B5B","_nHsnCOY7BRDPSH","5xIiOOUfKJAIDBJTAcP","t-FjkBIUrBNgBfMI","9gKnkENOTADlBOHOC","tvHvyDKqBJKXrBVFFXQJWI","7uBnnD0BR8BI7CQ","jnBvoDKMnBBREBOTDIZ","5lB_oDWDsBEAGhBObHNI","0W5uDoBXOIT2BFAAdLaXL","3Q_8DAMjBiBVCPNGHFJQNmBJ","gyB1_DFyBNSFkBSxDYHAYDR","1a9hEiB2BXMfpBQbWN","9iJxuFGeXARJUf","n9HluFEOPWGPHNjBHUH","rY5zEnBtCCfSDCaYMFeMqB","14H7jGIEENWAhBiClBEJH","tvHjmGQDAMXyBHf","1uH9nGSENiBNEFV","32H3tGTRUNakB","gX35FGF-BNnBwBTF","hSr6FVQBQ1BShB1BNFTEUZDTOJiBDMPVFQdAZuCLatBMGMTGCJYIYLqBFIJZPWIsBOONGGG","tuHpjHHZMFQIIcRE","0Zr_GB2BJGARHBT2BNALSfPFpBYDbFBdqCBaP","x1Hp_HDTERYYIalBH","0azjHBsCrBaZHLGHPNDXQHSXRBgBXhC2B9BiBVeACrBgBA","moElwHjBaRHPhB","nzFvrIMQHIfECTNNJUJAFHMNWDEJRbaBFMOCIILACSWD","m4DtnIHNfP0BDqCahBELJKaWFLS","rjCzjIOSCOPuCbYNDPvBElCIPWIVtBShBHJAZKBcwC","3iC9xIiB2CZWJASRFpBHBFQNTPIAcVmBCOYXJYCmBVSNnBCtBkB9BbDBPNODDM1BKGEJIGPlBWDGWWWCS","t_BjzICsBJObYZFEJOEANJFLOLFZzCAfSXGLJHONkBUOS","78Br5IE6BbwBMqBdHdUJ5BJKTHTjBoBFBXKRKGOLeBGG","8sFnlJBbICKMIwBAOPHJQZ7BIRMa","uvEziJHgBCYfTA5BWkBFhB","-9E7mJkBAAGRCHU1BPOTUD","0nFtoJXcOKJUNEXhBqBlB","4wE5mJGOVuBAfDFLMDTMR","41E7mJFpBGBYQCKPKEM","y3G3yJRbER2BkBNSAWPFEV","-hF7wJXkCExBKR","9zEnxJAYLIjBPEULDP3ByBIES","q6E35JzBBKJWGKHFLILhBTKROFkBgBRW","-rGr0HSVOCIUFUNKNJ","u9D9oIHmBZFOf","07D5pIXdaHYWCYbU","wzDvqI2BIGGTCIMBKVCTLJR","ssG_9IWgBLOPJDPER","6-D1yIDMRAFkBTCATcpBGD","88DpxIfWiCzCFW","m-D34IG2BpBIATWzB","syI15JBOjCbaD","o3H7zJmBYbSHD","ssHtxJCQPEfjC","o0F9nJBSrBKIZQRQE","u5D9hJFRQEcqBRMRDHX","wlFrqJbFFTqBD","yhI_9JBefAlBVNlBQD","2-Ht-JDUfVLPaD","40E5oJDVGbIAIc","-jHp7JeQdWJcRbYN","yyD4yJCKLWVLQV","pvKh6CBKxBEJLYL","r1K7jDPQ5BCMPmBN","viKxgEMQJAhC7BSDMOcGMK","7Uh-DDeLUZILTEN","s4CtsFHmBXLAZ","glDxrHJUZFX1BgBLBOJEIIFOUS","g4Dv_HDUTSOKzBYIhB","21D3_HVDCgBLCJHTSS5B0BFPMKC","uP17HEKPmBNGLLAlBONIQ","kNx8HNkBRBHVGJMFDQSN","v9E9jJRsBEdTaUpBBNQDHY","z5EvlJDUTkBNTCxBQGKJAW","72EnrJhBmBXDQX","rlC9vJFIPJDVNHBVDIPFCPYFFMaADM","noCp2JSgCPWEbNSLjBAV","v0GztLEMNKDYZEDhBgBR","j4Bt4KzBFMJWDCNYE","h6B54KXAEfcQ","r4G1tLJQNdFzBOX","r5GptLBUFAZhDEnB","51GnuLDQLITXNtCIDMMKkCKF","28B-yMAQHC_BVWF","mvM6vKAY_BQAV","ujMgoKMQBSXMXBBbSR","6wLi2JgBYXBNWQOIeFEZVJ_B","inKw3JMePGpBD","0vH0pJDUrBwBBTSlB","ssH0pJZmBgBYlBVNVeX","x4EomJPUVDJdyBZ","-vJ6qIAoBJITjBKVGO","4zLk8GSMHChBANNMdYG","9K-yHDsBFGRLQxB","7LkzHlBIDPcbKI","psCg_FEUfMXLIHmBD","g-DkuFqCOZKvCBEHQC","i_Cy3EC4BbRGRFbMD","g0C0wEKCDOJEGoBTLGf","x8Bl-HBcLGtCxBQHoBOSB","7gC_gILoBbtBKdUM","4vEz-IUpBuBIGITQfIFWJD","ihFhpJBePAEnB","9mClpJHeXHK_BMIAY","9kCxmKBdSJIgBBWDJ","2d2oNccDO7D8BHNkBtBCZGDMQSDDdcnBiBKEITG","yhDkhM8BiB1BW3BPBZ","68Ky0K0BgBOWBkBRYhCFiBLObVhBARpBFIN","oyM-jKS2BHIMKTSLBMPrBHIJhBIMnBsBnBEIZUBMKDGI","m4KouKRBAjBafmBkBoBKKMLKIWJabH","muByuLMkBPYZDrBlBLjBWLaQIL","4pKkoKqBmBQedwBrB7BCTdTBRkBK","g7LkgKOvCJHLIHFbXANKKiCMHIcQEOQNMMIuBjBABWZKNL","gjKklKeXaDMQKwBLJAUJMBLXGFLXSDbKX","ogKs-JoBzBBmBqBWCULAFKAgBRcbSEvBKLLJAXTE","8sKi8JOKEOzBuBAfTEKZLDSTL1BYBSQKW","woJu1JCNSTWCOhBXSbBWPTJeCCRcDOGMeUBVQEILeNDTY","6rHyxJYMNCYqBdKXPEFpBxBJjBTPANOGEFEVOCCMFWkBIPiCeAJJ","zhBkvJSBRSPqCTEnB5CBfMRQMqBC","koJizIhBblBvBKFyBewBMAOgBDQIdoBPGpBL","ktJ8vIfwBTCUjBGhBiBnCBMQAAU","yzCw_HlBIbRMdDLmCUCS","5kB23HDuBZDOnBgBXCfSAQRIuB","m8E4gGwBWOQxHrBHKhBXqBNLKsCCqCUBG","-pDojFhBrByCeGYYQOe5BXBN","4oD2hFVbJGFLFKtBjBjBhBDZsDuCQQ","phHrEkCfIIhB-BpCNOHEP","7zC18CqCvBaGlBMlCiCPH","hrClhDuCJLQtBECOHC5EoBFNGNoBP0CJ","ljC3hDUMzBK1BDnBOVROT","z8BviDOMhDYLMBFBROL","v0BzkDnBKQaNNZAHTiCP","jXxjEUYNkBpBBtBXWd","mHrnEiBqBnBKPQLF3C_CLhByBgBgBoBWABVUqBQB","4nBprESOIeDQjDFhBYhBsBvBPQfJJQRIEBReKaLEdVRERmBa","8pBz7EPYdWLEJPJrBqBpC","jiIpxGgELCQJKdBDOhBILMAQlBV","j5Hz0GbuBlBYdOXHHQFZcJmBjBuBT","7kIngHEUTBRMDMPCjBRKPQDCZkBLIVOQNQ","70Hj-GekBLMMCNebWXJDVfjB2BjB","kpEplHSIRUXDlBcHSMWJgBVHblBWhC4BTKQ","z5F9kIKIBKRKF0BPMRZKLNnBQIIJdL","9wFpwIWRAcdAbmBBRfUGRNBfcHBHOGVwBhBBbqBDdaEIkBP","-_EvlJcjBmBINaMEBO1BOLJIFaFNL","kjFxnJuBLSQPIMKhBGQELIEGhBYLDIbJR","2lE7kJawBEcJEdhBKqBNUJDTpBKPDbQb","4lF7rJZAHGBLzBVDTWNZbEZkBOWWMWZEcOBIUBGKNIQE","jkCh3JJYhBeLpBbwBE_CQHKmBGLH3BIFEIG2BEdQFFLOG","nkC5sKmBFwD0BVUZCKNDRzB0BpBKJDFZMGMRzBPcZ","14G5rLEbKAIVGjCELODImCgBoBJMNARVDGQiBKBBgBHCPDPrBFCAwB","05D9iIZuCVGNVKFHNMHBLmBnB","47D1vIrByBPEGcLFGeNIV5BKFKKILNBAJWhBUFSM","i0EjhJFiBRHHOLDOpBQF","gsExgJafcEQSWyBRiBCTHDTMHFERHJlBH","w7M2nKSmBNSCgBNiBEwBL0BTEHWFuBcGJcOQlBBfMhBsBf2CTebenBNVdMxCHpBrBdBPVF2BxBGlCWPgB9BmBZiD5CwBHOfWK","-sHy6JdXxBLXGHYnBLnBjCgBOBH3BvCHADQMqBBiBbaHNVJFNKbFNU1BB5BISMTYiBEHOSgBdChBHNQEVtCYD2BoDEUPackBIEYdDOOAQgBiBYwBiCAuB","6gL83IBuBPISIDIMBAsBoBiDfYDWQgBtBgBNqBhBFvBnBLIFXJKFDIjBcXWFAfKHHdFLBIXNATNVzBPbVNXGhBgDrByBCmBkBINFFSD","9uEg1I4BiBYETwCnBcAc9B4BZqBJwBHFPkBtE8CRhBRNFZTP7CJZNPXBvBJHQhBFTlBjBRH9BYnByBRANhBKHRTLKFLZKThBGvBwChBmBhBkBHwBtBOCsBnBsCpBUCgCdkDJqCXIOOAzBURQNFDeYG2BJPiBrBQEmBQUoBUwBG","p6DoyIWmCVTH6BjBCtF5DtCEZLSpBXPFLGTKJwBFQImDCePUgBASWhBEY4B0BCcLE","3nHxxDoBUlBoB3BQPODSnCeXJHGAXUTNBXQTVCbZ_BWpCBbyCNyBQWWAcOOI2BgBC","g8B_5DWQPaBiBRDMDBNdGefvBQkBfVAJMPJxBIjBgBJYXIAYCLcDEeHExBRMdNOEEXIfPBRdGALOFfXQhBMFaIWLNFBXNJbGMXmBPILVHAVXIXb8BNOMGSAZiBhBLgBMGHSSHCJNFINegCoBCGZNdKRPMXClBvBvBwBJBAbSpBjBIIV6CdOMZWDOGcQQWGiCPYEQQEWLWfcBcSkBuBS","0drjEXgBWIBUPSVIxCPxBURSLBnE5C7CfBdMFeAKRrBpBBVanBwCL4BkBQiB0D6BLfqBPDpBoBiBQcQIHGIQgBe","sL9rEhCGXYzDbnBZNADabZdGHFuBpBVlBlBCRNDWQaBOTABrChBNNVGXF9BpBLLPaFGJbLSAPPZFRbqBcOBxBtBRDEHkBhBaFKCGWYOuF1CSAESIDAXGByBeScmBQVCGgBNGTaKQSBIT8BXVbCFQMGJJrBKMDpBKBoB4BU4BrBapBBJQUCCP0BQyBoCU8BTNHCDQWgCNwC","hvHjrGIiBVAFRJDAMbakBFIGFK7BcTALNQLFNpDoBPLXItBJPOPHVjBIbiBBOiBMJJHgBIuCTILpBKjBBHTcTWfWGgBHOTDN7BONpB7BfLPcLJhBkBDKMIRmBJqBUHQQEIUIkC0BOIOSBOaUKIgBQGFS","uqDvvGVsBQmBFiBJIVsDbYUSbsBKwBJSDuBDSZcZ4FTgBEgBVqDA2BbiDdWHJL7BA9CPvBExDsClIIJkBLGL6BjGErCWZBhCkBzBQOILOe","72HxmHxBhBFxBPTATcGFdUTY-BOMIVHfKFWMJfXTQRCbccCciBsBWARYcXe8BAdT3BWfRJCpBeNQXOA0ByDLkDPsBZWgBFNsBMadSyBITYiBBMSYIGYmCPMCGMkBIRsBlBcZAPkBdMxBuBjBEHRENerBcb0BTbGnBHR1BEgBrB0BA1BVRAOJClCEcfjBGJhBUNbHVhCkBNqBsBDNdrBbAKLLHIDFJEPZOEfXUFkB","mlEliHoBuBhBGLQCgBPHDaGUjBKbFEWLsCAIWGL8CKeOADUmBGELQIMoBfCZUxBgCAeSAGc5BcLKIMrC4BHOgBDpBiBD6BOQSEZEIMPUBShCoBPHa7BDZcZItBdgBLDKZHPGTVFTpCfXEhBUfCrBRXXjCC1BwC5DkCvEWNcBYnCeFQYAUWiBCXMVFhBGBcJDWKIMBERSF","l6HxyHvB3CATMEEW2BhBgBEPbqBHUQLTQJbFTXbFJFBPJCRTgBLAN-BJ7BAKLKCLHQNZIJjBChBWXHNuBENNAJUZyBmBBGLDOiDGXFfMPkBDUkBSPNNAZLBFhBKDJN6BjBuCJ0D7BsBhBMCQ4CNGRiBSYhBOLUlBSDWXAGQiBMqBVUBLkBnBUlCnBGuBHShBEbUNJNIhBABGSE2CFKuBRIUKnBYzBXBKiBiBfeRJCUTAPnBDkBPPHlCcdmBFrBJFQnBYGoBUkBLEKOBY1BbLOQOEiBXAAMbXCSbUGI","iuE9kJPmBjBBBnBcNGLRCZYFeBVVhBKxBPBEiBHKNJMgBUUBehBNCRRISagBYMTC4BMOBIRDXOEgBXtBJCPWTPPapCjFQBGYGbYTJPUCHwBSqBMGDjBQKIxCKgBMLbzBJeTbTFWrBSFKAQoBeDUSHXWIIFyBgBBYIHkBINsBJI","h5E7sJaLvB2BCIYPFgBtBEmBedYBMUGbSRXAYPESINYWPVqBSLDSMWLBCMFFTICQJCKOJKEMKKLSNDAyBRNFmBNaBFB6BHKFTHGGTTFJPOfQBHZMCAPsBlDFlBOXTCc3BHBXkBHlBVPWuBFMPPHcDJVcZlBKNUDLZNaHPjBGALPLBpBaTQCUWANOKBNWCAiBKFBRIAALKDUUCUOPJNMXMIDJeCfVATNMHJIdVJG1BTcHLMLXBFJLMPHOXOCSlBawBQIOFTJRTQXUHCZWAUUAXMRAmBJKAUTaKCJGIGNeSJCGLeHCZqBWBCPOHcBXbMJCSYZMQDKIIEePDRSSDHMQFGW","rhH3sLETafDNSzBsBiBOwCDU0B0BJWTImBGGkBdBAIoBOKQPkBMKJiBNCRlBVXLpBRPApBJRrBXGfTG","39GpsLbzDEJMIcJYEOYZOCwBGlBsBBCOLEiBSXWOQQDkBeHIpBH2BgCnBVYkBAGPDPKDeLNG9BJlBJPLCYsBBYLSjBhCPD","ogGv8HiBSIahBNJKWOTAdZLAFkBTMIeRYHKhBJBIMIXwBjBqBnBKDMYKLQZIJTPDXUPNJePRVaPBbWRgBG2BRyCGc9ByCNEhB5BQBa9CeBQ_BfNhBBtB1BdEdLRfgBBXhBKFcUGHBXUDnB_B_B7BiBGKTeA6BoCD5BiB5BKAKcWEB7BMPgCRwBtBmBkBONaGejBQGiBJ2CciBmB","2vFzkIvCVJHENyBHkEnBLJWAFfeXKvBgBBYKFaaesBLwBOOqBkBgBUsBHMdLFObGDMKGESPQZAHHSbDHRIPSViDrBWZDTPMTbnBNvBffbH","-3L6wLZoBmB8BONPwBIKDkBRiC5BqBdKVPrBKdLPO3BOxBe3Ea_BoB1DSzC0B1BKbWjBCbSZBzFsBIZH_BVpBdLpDM1BfZIxBNDNtCY3BCLJNIpCIAKVI1Bd9BOfCZJdWzBIRMNH7BKHRVBbTDLYRTrBQ7BLLGnBNdCrBMjBasCgBQgBHKJAnBbxCOlBeKDQUkCkBgB0CBmCNMHGZaFPdWN0BEWkBHcdMtBCHIEI8CasBhBcgD6BI8BfcC6CrB2BpBgBJ6CEkBZyBKGVkBCKISDKsBSG2CVUI-BRcAKJIGEHsBgBUAsEvCmBEqBHVqBIaICDNKHKURQBiBIQHKWqBSDiBKYLGbYRGT6BX0BtBuBGFMSESFaZFDmB_BYHDXUD","soRg3JgF7EFOGgBRM3BmCrBsC3DuEX0BL4B1BMVwBAiBQmCyEuCciBaOvBIVFjBQdWXoBzBRfG1BeNkBMqCHKBWpBUNiBtBkBPKNJGY1CoC_BQ5Bcf0BDaGYYU_BWDXnBvB7BGzC0BfC7CP7BG3BVxBpCtBVLTCNTRRrBhBhBLjBGH-BcsBJkBvBOrCMXSCwBfmCLkCGYPWvBCfX7CbvB2DAwBT0GjB8EvCmCtCmBF8DjD4B5BYvB","26DwgKkCQBI1BoBDaKBrBsDlCoDvC6EhBwBDMMkBJUTsDfsBNqBGoDKc6BgBcCaYIULJPYANLFJEGMJSauBMJMENKOcqBMCiBJDBScGKaRFbSCahCeJUnByDmBwDbUhCnBROpCfnCgBbPrBDTX3BTlCHrCjE3CzCxD3BZDxCMZOfDtBf1CXtD3CzCRhEvCRhB7BvB3CHRITlBpBb5BDvEO9BrCzBJXhBNxBVfALaNIzBJbYtCHTWJkBlBYIcbIVeEONFtBIPEMSBsB8C8BqBeDyCxBGJNpBYVDHMNsCIQHETMEsBRISgBWQ-B4CJUOGiBsCuBgBEMGFG-BEgFtCsBWwBH4CIuCRgBTYKiBH0CnBiCnCuBFsCdaEUU4BCOSOC-BdoBvCDTIqBiBGqCbsC_B","tE4lIYgBLsBfoChBW7B8CE8BQuB0B2BduDGaIFGGXiBAaKMT0BEkCP8BAsCR6BMQd0DAaWaRIbuBBcKQJiBdWDSNZlBIjC_BjBXFIvBNhBkBTFrBxBHGPRRBQiBeCrBmCAmBSwBLSBgBPApDoDhBZASZfjBLhBULQCUJGCXdHMrBHPPEN1CJEbLKRHFPILhBPADpBLLFIFbRTqBlCJhBXTDPWrBLlB4B_CJ_EQCgBwBiBApBRe1BTSWnBGpBVnBnBPTOUATkBCPdhBCjCIdHLLCSNuBJQlBRzBBvBOjCXjBlBRI_BHpBJTVRL7BNPzBUNFOdNFLKLmBHZDdWNSrBPDZd6BlEDdTNKdMJCKKACwBeoBWOuEY0BVelBuBVmBIoBdsB7BDHcJ4BrCmCNSTEIQbGzBoBRYYAeGGGVAWSDOMCViBcAFYGJSYaBkBUdJNIDcGKJAQOKKDCaLSDNTkCOADLMFKKDOqBHgBOHKdJLGL2BnBCDGEKSDYMiBNMCRYcQEQOFcSdOGQJBLMIIAJYmBamCIuCSM","rdi3GTLEHYAiCZnBpBLIDJYPPLnBMAhBCHeBObaHMlBLFIbgBRDpBIMMFUOKDOTATYAqBV-CXCRsBrBeBuBKUOQeiBhCDzBTbUZBfUVLnBEZwBLcYHYKSKiDbqFIGAaOYWMNpBYsBEgDISJ2BSoCBkEHmB_CmEB8GTUEYJOLAASjBFJYKGiBJEU5BuBAYKKJOEGnBSIUHQaRRyBLGXRxBPIXKDjBXITbSCLNGLLrBFnBfXFKLnBPCRLJSpBKGkBPiBlB3CRHHGR7BKEJdHoBTDbyBRHNNDcLJLUdbZjDcClBTVuBHKPHFGJ0BZCJdvBZCHNnBJELVHYJAHTAMRJL","ogB3nEkBAoB0BzBuBVuBdmBGuDJCpBvCARUlBRFCXlBpBJjBVXFtBNNWXYSQROCKPVpB5BbfBZVsDiB5BhCsBHCLLHbCJJMTJPJAXYxDhBbOhBAKMdDLlBOGKRVGBZnBjBDHSFAHXFJSHAJXAFUAmBXGJb3CNJbCETaHELHhBXbtCbAFuCEHNrBTLVhBDHJuCKgCRTKWcOEMHTPGHgBGyBXKtBNbaKWPQCOXChBRd1CVPZgCe6CIII0CZGGTmBEOPBCLPAJMiBkCFSdAXaiBBgBLMqBzBQOIeHamBHYkBhCFTMrBiBRIZX1BCPKAgBaBaUyBMmCLUZDFYXeYDUdUUPDCKaMOhClB7FRP9BUJHIVyE3DmBXqBAsBYiBBmCwBxBoDwByDF-BIS1B4CLEdJjBWnBuBX0BQuBYWwBGiBgBSgCjBgBnDcdiBJsBJDDfJBTQAKQO-BIEebUYsBAQ_BiBtBfRBL8BSQEPQF","8-K4xLDUnBFYX","6lJ-9KUuBPNdMMd","q_Li_JEJiBHCSMMZG","ojDl2GBNSFARMAHoB","oYt6GXgBCLNBAJSFTDKJUA","1xBjlHCkBRHJVDOHDFX","sxDx5HbDKJD5BMVGOHaMEIc","sPj2HFQVRFMBjBMFESQA","41L23JJPbEJJIFDHaMcBCY","k5LmxJYQNBRSbV","yuLiwJRYOWBUbfFdUMINTfKPac","s5J22JMaPqCFLEtC","g7JgvJGWhBIMjB","mjL-3IFUjBDRV","ytLu3IfPF1BQGeuB","shF6gGBUpBXHR","uxD-nFBGTFhBdJTMIGH","8mDmiF1BnBFXSK","8kDk6ERORJAZkCeLG","y9Ck5ERFVhBGJSICU","8-CmqElBPDVWK","h7B9_HRgBZDDZKIGDIZ","r-BlyIDlBQHKULe","jjCr3IDSbGRXmBT","niKh1EMYPGlBLEH","0rBl8EJORXOfII","8E1-ElBJeHIXGY","68HthKBLYSiBuBBIJFQWLDZzB","o-HrjKHViCqBDA","3mCvnJS8BLNFMHTFT","9jCtvJTEHLBrCQG","7iC_2JBKVFDtBQI","7lCrkKcPBhBGaQS","nkC1pKDQNMCTVVaP","57B12KOQNEZVKJYEEK","l1Bl8KQXgBIHS","p7BhqJP4FXEHUtBEpCnDmBHMRgClBU3BYC","v3Bj3KKON0BhBOnCJJZiBIKFjBRSNFLKP4BFMS","j1Bl7KU6BgBYRGnCkCZGSdHFGXNrBQlBWP"],"border":["2Up5HlB_CTFzBIfYRyCPSjCW","tZhtEkBiBEwBgBcGwB2BW","_I7kEsC7BKUmBYqBIgCJUG6ByB","4lCjoDGfJnBlBzC","6sFt-EyDMcL","8hRmrKJB","yhRkrKGI","iiRurKIFHD","iiRkrKFC","8hRsrKEC","4hRsrKEA","8gR0qKIIFE","-gRgrKBL","inLvuDgDH","0jLlrDMHO1BkBbwBP","iqL3uD6BV","mhL1rDUB6BS","8-KvoDODCNJHPCCrByChB","0-KzoDIE","s9KrlDMVJPYXOpB","ygI_vC-CGyFhB","o5HzsCwE1BsBjBuBR","uqIvxC2DB","ipI7wCsBT","ovI7xCsCc8DVMYSK2DXuDWkBB","kuIxxCkBJ","88KnlDQD","i-K94CrBtBGTlBHGTTNSVLjCcLAtBRAWhBLVY5BCX","63HzsCuBA","2tH9hCWHiC3C2B1BKXGrCYvBuErB","ogJ1xCwBJmBEYmCUG","2-I3wCyBd","2kJ1vCSAB0BIE","qkJvvCMF","40JtzCUEQgBiBQemB","izJrwCUTO3BUV","4pH9iC6CGkBa","yoHh_BEPd7BOZyBV","sjKz2CYAYO2B-BO2BaOeuBOE","i_J9uCGZLvBQvBcd8BZU5BUJ","4oJ3vC6DCKSFmCiBS","unJvuCWLUb","ivJ_wCiCiB-BN","4tJrsCMJQnBHhCKbMD","umJtuCgBB","ulJ9tCgBP","-5JvyCgCCqB0CQK","83JzwCmBtBcN","soHj_BGC","-tKt1CWCgBgByBD","krKzxCMBIxBeTSlBWL","i2Kt3CkBGkBcoBKMaAcuBe","syKz1CuBjBoCV","8xK11CQC","mxKv0CWlB","69K94CIA","u-KzyCGJB1BYjBJXEHXjBRBFJGV","m-J7vCGBWgB","49JvvCOL","qqK3xCaE","mpKxwCkBlB","87KzzCsBU","s7KtzCQF","w9KhzCeO","o9K_yCIB","41SqjKOA","w1SujKID","6-Sg7KT8BKgBLQEUiCC","ghTghLLM","0gTshLRG","igTyhLRaMK","4iItvFnBDNLK9COVPvBUzBBpBRpB","ukItqFQTEpCSVePMbVTzCG","0jI7vFbO","2iI5qF4BM","-hIlqFYT","kgInqF6BC","o8HzjFqCnBazCHxBKbWJ","i7HxjFmBB","u5H9wEVLDVcpCFrCgBlBMZHhBZtBNlDWbJ3BalBAZWR","i8H7wEbhB","m7H9xE3BgB","63HvwE4B2B","s1HtuEqBLkB1B","-8HntEQLH1BGRjBjB","o8H_wEFE","q0HzuEiBG","-xHtqEWHiBtBG_BOP","y5H5uELA","m5H5uEHSSKRWGQeMuBB","6vHzqEkCG","guH_kEoBRAnBf_BONBVmBV","q8HltEUB","w7HtsEaX","-sH1lEYYKB","8oH5hEgCtCiCtB","mlHjjEQCmBuBKA","qiH5hEgBF8BjB","ohHhiEiBI","4_G_gEwBhB","q6GxgEwCW","m_GjhESE","68G7_DsCnB","4nH3hEkBB","mnHzhESD","8qC7euBW","0rCvaQNCVjBNPLGPlBHMjBONQD","4tC9eMYWIUSCWLkBGE","utCteKP","4sCteWA","qsCleOH","owC7bKIH6ByBWiBE","qvCtbeN","oqCvasBA","gmC_XgDtBUdUD","-yC_YOJMhB","slChYUC","mkCnXmBZ","gkCpXGC","0iCzVgBNEhBIF","6hC1VaC","wgCnVqBN","--BlVyBB","i8B3RkBhBBLQdFLwBV","-6B1SkBe","y5B9QsB3B","04BpReM","u3B7OWZQzB","w2B7OeA","21BzOaH","k1B5OSG","-zBlMWZG1BKD","wxBlN6BgBUA","gxB7MQJ","2wB9MKC","kvB1LgBjBSD","muB7LeG","srBjKGZSRiCL","mrBjKGA","0oBhFIFDrBOjBiBzBeX","ykBlJqBCKGIeiBKDUOOMoBOK","yqBP3CpBJfZRHnC3BxBQfTf","msBiEWlCjBVChBnBT","yqBPAA","6rB-DME","2uB0MVVNxBbTDrBrBZVjBGNgBTEtB","szB2RtBFdzBxBfRnC","8uB0MFA","k_B6bxBfR1BrBtBnCRlD_DFXjBZfJ","8zBoRHCCMJA","ihCybrBT","2_B-aRc","slCogB5B1CxBTTtB","shCwbJC","2gHv1HVZTD","s_Gt2HBWYiBZa","o_G7zHjB7BND","29G71HfKtB-BhBMVa","ylHhzHVDZhBpBJ3BhB","ghHz1HJE","w5GtyHpBF","m4GzyHHkBhBQ","82G_wHfE","81G7wHtBsBLoBVM","00HjrHnBflCRvCtCvCvBR5BpDKpBzBFC","6mH1zHnBU","szG7tHVD","g6HjvHTH","s5HrvHRuBNQ","ygI7tHtCJlBG7BnBZA","o6HnvHHE","s4HttHjBG","o3HntHbURmB","61HtrHTD","m1HxrHRO","ghIpuHNO","wjI9uHO4CkCUoBciCYQeMgDxByBDOKOaKIWCuCRsDQA","ghIpuHwCT","yrIh-GYAwBeGKL-BMM2BWkByC-BWGILkBwBuBQ6BuBwCF2D","-pI38G0BpB","4iH5oGWO0BkDgBeiByBUKuFF","uiHznGKlB","-4FtgGWBoBQ","yqFv0FgCTKnCoB9BqBRsCrCsBH4F9D","wlGtiGSGoBgCaO","-hG__FyDtC","iiH1nGMC","q9GxiGoBf0B7C8BnB","s_F7gGuBGkBW","86F__FwEb","mrGpiG2DS","koG5_FYLWtB0BV","0xG_iGOWOA","oxG5iGMF","mwG1iGiBD","8uG3hGqBd","wzG5iGwCG0BciBG","wyGpiGgBP","m7GljGkCU","24GxhGwCzB","muHhjGiBI","mtHziGgBN","mwHjjGoByBgBM-BwByCgBgD6BkCyCwDiB4BB","ovH5iGeJ","mcl8K6B0EQ8CzBuOyD8D6BMcS8DiFP6DlBmCLyCLU","ykBlzJxBH","gjBtzJ7DkBLM8B-GyB0C8B4EDyCjBgCHcS4CBmCZ-BjC0C_B4BRG","yd3yInCF","qb9yIpBcBecwBBmCbqB7BkBHOCqB0BwFOkDNqBLkDhB6EXYdI","qWr2HrBHH1C","_kCxDMxB","jkCFf9CGN","9kCxDBA","zhC-CLXjBXZ_B","9jCRFM","5_B6DxBf","rhC6CHE","n-BmEXJ","_-B8DZB","n-BmEAA","t-BwGFTM1B","x-BuGEC","vhCuNKrDmBzBHP2BjBAL","rhEvkBKuCamBASVYIoBHSQcQG","z_D3cMGkBmCgCoB","9_D1cKB","j4DlbWQUwBWUEWHOMyDOUiBS","j8DjZmBrB6CV","pyDpTMIHQGGyBGWUGQCwDSU","r0D1SiCT","htDjO2BY","5uDhNYfgBB","vpD3NyBwBOiBKG","rrDrN8BL","7uDjNCC","9uD9MCF","5mDxLWUfoBRyBDQIE","lnD_KMR","x7CzHIQ","3iD5BiEnBUzCwC9B","36ClHD4B","p7CjHSB","_mDzHSgCrBcFQEc","xnDvHSD","76CtFFH","h7C1FPYBYbkCGMaOIQR0BE0BUK","7nDrDDA","_nDrDmBW","vlD5C4CgB","5mD1CqBD","v5CyCeeeOcsBgBW","h7C6CyBH","x0C6FWcFoBMG","31CgGmBF","pzC2HkBYa0BAqBME","1zCkIMN","jsCoKaM","3sC4KUP","9tCqKmBO","_uCkLiBZ","1vC4KWM","_wCwLqBX","_lC9FNFHT","1mC3GTINgBnBaFaPQBaTMEYdYbwBBIWW","zkCjFRhB","llClGZI","trC4BNB","7rC2BF0BcaMuBSK","jqC6FIMHeSKCMhB0BKGFObS","nqC8FEB","m7GwgHQTGnBPTVFHZXVNvBqBROVZhCN_BY3BN7BQL","86GugHKC","4-GmnHdFNtBrBzBbhCHtB","yiH-rHjBL1B7DXR","g_GknHHC","-mHysHLnBNHlCF","-jH8qHrBiB","2vGyhG_BlB","qyGkmGNFLlBTREXpB7B","2vGyhGAA","y6GwxGFXQ3BtB_CRhCfxBhBdjDxB","2zG8lGrBI","rhCuNDA","toCuNPjBxBRZjB","vhCuN1BhBfJ","lkCiMfCCITCRajCG","1-KmmLTjBHnB","1S1nE8F0BQoBuBE","lUlnEwBP","pVtnEkBI","5JllESM","7K1kEiBP","nJ5kEIB","koHqqBqBTgBtBaNApBmBfSpB","gmH6pBkCQ","2kH0rBWNCjBSH","6jH0rBcA","k3G-sCMJSrBaNIRARXNM5BQbaPD1BejBGtBZViCzCEfUfDlBMpCazBiBTIZT1CGVwB3BiBTOvCgBxBaP","u2GgtCWB","g0G-2COlBA7BINkBJMLbxBBRUvBBxBUR","wzGg3CQB","qyGw4CmBvB","kuGg4CiBK","8sGy6CFtBuBjB","4vGg4CkBI","mvGq4CSJ","yxGg4CYQ","8wGo4CWH","wsGw6CMC","0qGu8CsBTQpB","6nG07C0BImBS","6jGg-CUhBiDPKZ","uoFKmBeqB8CuBEAkBwBG","umF4CQJwBjC","8lF6CSB","qjF6GgBNEjBMDApBOXUH","89EkE6BASIGwCQM","opGAkDU","8nG0BMDgBvB","svGJoBQ","ytGM6BV","2mGiBmBS","6jGoFYTYrBeHDTVNINgBN","qtGKIC","ssGUeJ","uiFwGcK","-gFoHwBX","8wGC0BqB","0wGGID","66FsDgCU","25FkEeDBPID","g_F6CkC2BYE","s-FgDUF","-9FgDOA","68FgEkBf","4uFmFSgBG6BUQb-BYMaA","8tFyFcL","-4F-DYG","o2F4GWdsBJIrBMF","uzGM8CwBWYU4B8CU","wyGsBef","miGyE0BW","8hG0EKB","61F2GOC","40F0KKJC1BW9B","yyFwJmCkB","6wF6KmBlBSD","-6G8EMGCSiBG","w6GgFOD","u9G0FuBc4CE","u8G6FgBF","hvIvrFZOhBBfaLsBVMT8B5BwBJuBHA","72I_jFPH","r3InkFzBWPD","_1I3jFLH","r2I_jFPA","v5I1jFhBd","x6IzkFvBUKKFWciB","z6IhiFYe","h7I9hFOD","p5IphFEUXC7BkBVC","75IjhFSF","v8It_E1BX","l-IlgFvBoB3BKmBgDaOO4BgBUDkCkBS","zvI_4EoBuBCWMKCsBPMUSO4BYY","vyIt3EYH0BrBQC","3yIx3EIE","hzI32EKZ","hzI52EAC","lzI12EED","pzI32EEC","51IlyESLERMBFNKL2BLIXNTGJNLCJ","h8I91EmBoBGc0Ba","_8Ij2EeG","hsIhyEaiBAQVaAWLSWiB","xsI3xEQJ","x1IpzEHkB","r2IhyEICDhBWH","93IrzEMEFI","h5I_yEkBL","z3I_yEIQ","33I_yEEA","j3IvyEYO","r3IvyEIA","hnItuEMO","zoIntEiBBQjB","_lIhuEGI","1mI_tEWB","5oIztEGM","3qIxtE-BB","hrI3tEKG","zrIrtESL","24CjeTRnBL","62ChfVaUcB4C","09C1YLHHpBdTPVHbGhBXTfAPb","o5C_eRc","22Cza_BA","20CzaRI","k0CraLA","mjD9XZTxDf","6-CxZVEPY","omDzWlB5BNA","0kDtYtBQ","0oD7UEnBNXRH","4nDjXvBQ","-vDlTAhBSHHPzBtB3BL","8sD5WbkB","gsD1VbPXA","sqDlWfkBXG","ivDnSed","gwDlTBA","wuDrSSE","ktDzQDLwBrB","6sD1QKC","kuD1OTfTBBd","m6DjRlBN","g5DxRPMCMUYWyBkBcSuBAS","y9DtQ_CZ","y6DnRLE","8_D_OhBNXjB","i-DxQPE","41D5H5BlBV5B9BpClBNZtB","qvD_OlBK","yhErNZtBKFLD","2gEjPZE","knE3JpBpBKLoBLiBbENTbGhBbT","onE1PTqBVO","8iEjNZZ","iiE9NLCDQ","-lE9NxBD","skEhObETa","y7DzLbP","26DjMFS","w6DxLLD","k6D1LjBe","g5D3KLA","04D3KVQvBqCVE","wrEvGTBpBhBjB1BGLfH","0nE9JPG","izEzFXf5BXjBDHHCP1BT","wtE7IIU","8tEpIKGAMxBOjBa","4tEnIEB","u2E1FjCX","q0EtGVE","2zEpGTW","0zEpGCA","w7EAbTZALLnBrCBXORPHJlBHF","w3EpGhBU","89EkEPjCZhCHF","q8EHZI","snHw3HUXEdgBhBEzCRpB7B7BKhBFpB","smHq3HgBG","shHwjI8BhBInBJjBQNEVF3BWZQ3BHzBYRIZaJ","ogHwjIkBA","y_G-jIWN","6-G-jIYA","0-G8rIKNBhB9BhCV7B2BLIvBUT","48GwrI8BM","s8G0vIATchBRjBCRJNKJ","s3GmvI0BKmCgB","g3GwvIMJ","g8GwvIME","m7GwwIKDGXKD","s9GgaJ_BEbNzBmB1BKbiBfAjCQdH7BUfKrCkBZAlC","w6CqYuCIGyBMB","u5CofMBGPJTOpCHrCGdOD","u_CyYKKoBC2BSsBeuDmB","w9CiauBPQf","wpDgbKSaG","wnD0bgCT","6qD4bFI","0qD4bGA","8qD-bMM","0qDgcIB","yrDmcEO-CyB","orDqcKD","s2D6bqCQOiBQE","21DgcWF","m1DgcQA","0zDmeOJkB7B","w3C6e-BO","q1C0kBMLApCmBvBMvBID","slCogBYGsCqBeiBAM","qwD-dyCG","0uDme2BH","ozDgeMG","8yDkeMD","q6DudqBS","05DwdWB","28DydKAOSO6BWW","07DgeiBN","upCmjBDB","qpCkjBHOWiBmDM8BQ","oxCgjBQQeM","6uCwlByBbczB","4zCujBMU","2yC8jBiBN","u0C-jBSWKA","k0CikBKD","mgEi6BkDhBRRL9BIJhBpBkBTIjBHHKVFLiBhB","45D04BsCQakBqBE","83D66BgBXIhBUL","k_Dq5BKWYC","o-Ds6BchB","y3Dy6BKI","u4D-7BrBPQb","o6Dm8BnBN","g5D47BRG","i5D2iC-BhBcZFjBcbFXTNDhBZR","66Dg8BRG","y4DoiCQO","s4DyoCHRGhBYTELhB5BGLFhBON","g5D4pCHFCbJD","w4DyoCDA","44D-tCqBLLRZBoBdZVczBRJ","05DspCTM","s2D2tCWC","gzD-xCqB1BgBVCVgBlB","63D0tCeK","i3D4tCYD","p5BsvDqBqBmBE0CbuBGUFkBZgBHYX-BSmBkB0CKEROBIbgCVQZK1BaHcVObBhBfxBIPiCfenBYLMPHPUXyBPSEKgBP4DIkBsBa2BsCuBYeJOMkBGQUpBqCgCgBY6BHyBYHmBOUXStBFNZJRhBWZHnBkBTIxBMPuBdKbcXgB3CHrCNRQpBKLeBMCCMUQebEuDYQMgBUU0CGWRIhBcK2BXmBDcOI0BiBgBGkBuBJabhBpBHXe5BDJ3BPJLKRHPCpBYbKjB-BTaIAmBmBU6CMOjBFnBLJZDPbQZCdSRHlBSVEjB","zC4yCBL7DlB","xGmxCfE","xHqxCJB","wCi3ClBJlBdvCfHREvB","vC4yCDA","oHgzCFD","iH8yCjBeLkBNA","yIy2CC_BrBxB","oHgzCAA","kF-0CLB","4E80CTSJiBpBS","qvG_qExBH","4tGnrEdsB","0xG_oELJAbbHXV","0vGjrEJE","q6GxgEVrBObDTnB7ChBPvBpBrBHjCf","0yGrpEfM","ruBt6CB0BNqBG8DR6B3B8CT8EJS","zzB1pCbJ","v0B_pCzBBjBSBgBWWnBOK6BKOiDe","9xBvpCbJ","5yB5pCZE","9yB1kCmBuCVmCGwBZOdkBXKdoBtBGpBuBAM2BgBQUASzB0BxBBlDoB","l0BlkCcDML","pgC_0BzBhB","9hCh2BTKiBoB","p-B3zBBNdJPT","5_Bj1BPE","z8Bt0BhBL","19B50BAcTG","vhCv0BnBL","3iC70BzCcQkBBSNKGM","3kCxxBYSHaKQmBSJqB2BwCEuBJkDbW1B6CAkBMI","llCzxBOC","5iCtiBMGRMKMHK1C2BTePG","3jC7hBeR","3mCreVT","tnC_ePIKkC","1mC7cWG","znCzceH","rlC3cFoBkBUDoBJQ","_lC1cUB","7kCjZLB","nlClZNOCOLS","_lC3XHB","nmC5XMoB","7HoxCQVEVTrBRJIbNbELPR","hyB6qFLhC0BjCyBpBOpBYVCPd1BKbTDZQhEeZBTVjBLhCrB9BffANJHZVVf3BItBaRhBjBNXAboBjBgBpBFTSfOFuBIfhDGdNRfNzBA9BtBJTApCrBVHhBTbqBdWAWNiCcUJAVYBehBsBNQMiBlBF5BmBxBGZlBVNf1BlBPpCMbDN3CzBLTFzBMrBcJMMGPwBJuB5B","-xI_iMVcHqBlByCH4B1CgEFoBlCqFzCuInBsCJgCpB4CnBuBH6BpByCb-CnEuFvBqEhBUPStBwCXmChBoBjD2G","k7F0-ChCbZA","o4F49ChBK","m3Fi-CNC","42Fk-ClBYFKKWhBoBRKNapBKVsBPG","4_F09CbLnBC","09Fq9CvCqB","2hGw9CZL","8gGk9CjBQ","6jGg-CvBZ","qiGm9CTK","kxFkkD3BAnBZ","kuFqjDLIFsBJE","otFilDPA","4sFilDNQEW","usFomDxBB","i9D-7CnBX","2gEi-ChChCnBN","s9Dy7CJM","iiEm-CjBP","-gE29CHM","0sEqoDXHQNZJV5BbdhCDzChC7BhCT5BVR","kiE-9CBI","itE4oDHZ","6sE-nDFM","ouE-oDLP","8tEuoDZK","s3E6sDNXTJ_CRJnBlBjBxBJ1BC","yuEyoDJM","8qFmmDvBc","spFinDJF","ipF8mDNc","0oF4nD_BP","0mFonDXUdmClBiB","07EqsDhCJ","y5EgsDzBGRU","4jFkrDNF","qjF-qDvByB","ogFwsDjCZ","k-E2rDxBGdO","6hFwsDdL","8gFksDTM","2mC27DAA","i4D01CfzBQ1BlBV","s2D0xCxCO","6zDiyCZD","67Dm7CLlBtBvBjBTFLYXDPdHBN","q4Dy1CHC","yoL01FpBbnCZtC9BtBH","khL4xFTONgB","8-KqzFxBH","q9KizFLMHejB0B","igLmzFdC","k_KozFHC","y7Kg2FLC","m7Ki2FLM","yvL4xFzBD","-tL0xFLE","ytL4xFFA","stL4xFAgBKKPI","66Ku2FLA","u6Ku2Fdc","w5Kq3FbJ","04Kg3FjBgB","yxLsxFhBA","wwLsxFdM","w3Kg4F_BE","w1Kk4FTOTiBMOAgCFObQ","mtLqzFtBLXG","grLkzFvBYDQ","spLs0FFD","mpLo0FVYIEFIKAJI","yzKg9FjCM","uxKs9FVeDYCSQY","prJ8gMLTCZQL","xqJ2gMXG","yxBwlFGYHkBJSTE","ywBioFRJJRGVQPmBP","7lCxWIMBYIC","3kCvVUMgB2BHEGOyBIJYrBkBKMDMKCDISU","tlCrVWD","1hCpPsBOHOOeJ4BSwBVI","riChPWH","xgC_JTD","lhCjKRSAStBSZYIeXODQGKFM","gpB8vCOECYNShBUFQU6BJQcIOQsBKEmCuBUSuBUSiDgB","2gBozC2BVsBdmCN8BhBmBH","4bsyCgBQ","0aszCkBf","iewyCgBG","4c8yCqBL","sf0yCqBU","of2yCEB","if2yCGA","if2yCAA","4Y-yC8BO","0Sk5CqBpBW3CmBlB-Cd","yIy2CUQaC","oMw2C4BeGKTWKI","gKk3CoCT","qOw4CeO","8N24COF","yP64CeO","oP-4CKD","0R-4CgBG","wQo5CkBJ","2xBu7CeCYM","0wB07CiBF","g0B47C4BauEGyBI2BcYA","szB87CUD","igCs9CcE","m-B89C8BP","iiCq9CSOuDW","-gCw9CkBF","imCu-CKB","_zBwrFUU","50B0sFETWP","smCs-CFuBPU","2lCugDPA","mlCugDTEnByB5BiBXuBNMeoC","uhC0mD2BKgBaQC","ohConDQDJP","mlC2nDOCGSPgBhC4BNUGQPSegB","0kC6nDSD","qlCmtDKQb8CAeKSwBOsCmB2ByCWOZsBdE","ujC4tD8BR","ypCm4DXL","6oC63DdE","xsH8mFBXXXInB","hqHyoFPLCfXP","nrH2mFpBG","jnH0oF3Bd","7oH2nFVaPC","tmHmvFrBTPjBwBnBa7BChBVV","zmHyoFPC","5hHywFlBjBvBVJZWTNF","xkHktFbOLoBTM","p8GkzFpCVZfzBZ","hhH0wFXB","15Gs1FNPEPFfRH","36GkzFxBA","z3G-3FXxBjBf","v5Gs1FFA","z7F26FrBR","_8Fk6FfCR4BGKNQQOAePK","1vGu5FRFFPrBnB","5xGw3FPO","74Fs8FrC1B","n7F26FLA","pyG-3FDF","tyG43FzBcTB","10Gy4FvBX","l2G63FDWXG","h3G24FHV","p3Gg4FJB","n0Fk_FPJX1BjCPTP","n4Fk8FTI","1sG08FvBjBRpBAd","3uGo5FdG","rmG-9FRnBrBV","poGg8FrEU","xjG89FNDRf","xkG48F5BmB","jvF6iGjB1CNHEL9CP","vzFg_FXE","hiGg-FJF","riG69FlBC","5-Fu-FVF","v_Fo-FxCH","1sFyhGoBiBqCQHQecdKNmB","ztF4hGeF","nuF0hGUE","jvF6iGODOhB","5pFgmGOQoBKwBkBkBMSiCcU","5wEwpGUK","9xEgqGkBP","5vE0pGeGMamBQ","lwE6pGMF","nyE-pGKC","r0E8qGkCd","ptEkrGuBB","r-EqpG8BqBgBIMeqBc","pgF0pG-BJ","nhFspGeI","hkFgrGkBF2BtB","l1E2qGaG","p3EysGSCLfGHeRaD","z4EisGqBQ","55E2sGYVOC","vkFinGQoBJA","pkFqoGXJALSR","jvF6iGV4B","rvFykGMadMOsBuBQ","5vFykGOA","vqFqmGWJ","5qFimGKI","huF0nGaPgCHOZ","srI64G-BF","6pI4-GMXHnESTcJ","soI89GuBc","2mI8_GkBVKlBID","s_H-_GkCCKS","u9HshHiBhBcL","m8H2gHoBW","42HmoHYRAb2BrCK1B2C_B","8iImgH6BG","6hIygHiBL","gmI-_GWB","2kIsgHqBN","01HkoHkBC","80HmpHGXSJ","swHupH2BAiBWSA","itHqrHsBLehBgBN","y0HmpHKA","2zHkqHcd","srHqrH2BA","-mHysHgDRuBV","ksHykGNF","2rHskGFO","stHkkGnBO","wrH6kGVH","6qHykGJIKUHC","yqHwlGXF","6pHqlGRMdgCMqBHM","uoHspGhBB5B1BtBT","kkHgnG1B6BnEqCJQFiCQqCLmBZY","g9G-xGbV","k8GoxGNYJC","s7GiyGZR","stHmkGAB","g9H4_FlBHThB","m7Hu-FTYpD8B","o3HihG5CP","u0HygGdc","wzHuhGZE","2yHyhG9CyC","0tHokGHB","4vHkkGjBB","0uHikGfG","w5HivEMDENNzCWlBYR","k5HkvEMB","i9HqgF9BflBlCDhBRpBrBbRdBdfnBKzDFzBSTsBNOjBMF","y-HghFhBX","w9HogFNC","8gIqvFqBdMrCgBRerBGdcnBI9BFT3BJ1BtBVlB1BnBbF","--H-gFLC","q_HmvFyBE","q-H8vFgBV","-9H8vFMA","g9H4_FyBTS9BYPIvBLrBpCtBA1CFLSxBvB7BmB3BOH","gmI8lGrCV_BfpBzBbNtCrC","ynImmGVP","8mI2lGbG","qtI04GMPJzBIVpBnFQVOrBApBPPjBHlBlCPHrB3DRH","goIgmGNG","ysFkkGG6BOYcSEW","q-Ek8F3BJ","y8E67FNEPY","8pFojG7BR_ExC_BxBfHXdNxB","6-E67FPK","ysFkkGhBBhBb","uqFmjGRC","05GyqFeKWY","k3GivFfvBBVoBPsBrBeN","o7G0rFJB","-6GyrFFIEmB0DuB6BAYYY4BME","u2GmyFUPW7BAVLD","s3GgvFHC","g2GmyFOA","qyG63FyCjBMVJRbPCZKPiBLQhB","4iH2wFKAMSO2BcU","miHixFSL","olHuzFuCWF-CUG","4kHyzFQD","6oHi3FyCCwBkB","koHo3FWF","uuHy3FmBKIUTYFeIODWxBkDI2B7ByBEWoB6B","8sHo4FyBV","qyG63FvCiBAkBNU","svG06FpCR","itGi6FXYBY8B4BNuBGmBFO","04FunFJWSwB6DuBsCoCesByBqBcOqBE","mkGowF4B2BmBE","4jGywFOJ","yoGixFyEqD0BCkDoBMMC4B","knGiyFWFYZ","9wDhnBhBLLPBjD","tjDzpBJiB1BuBhDwBtCB","9qD1lBNNAf3ClB","juDpoB1BEJiBZC","h5CjqBG1BfT","75CtsBTItByBVG","z9CxqBRJKhBLJ","n-CnsBrCaGIFUQiBDOJG","3zC5mBjB9BK3BbjB","t1CzrBHChB2BZQ","35CvqBWM","x3CrpBvCZKJ","z8CtqBPF","j9CzqBPC","xgD7oBlCV","nyCplBJBCfTN","jzC5mBTA","hrC1iB7BnBDlBJNXL","juC9lBtBY","xvCllBhCF","zxCrlBTC","_oC7hBfd","_pC5iBhBE","voCngBSFLNKVNL","toC9hBRC","1oCpgBGC","9oClfMVDN","jpCrfGG","pqCzciB1BFJKX","3qC9WNHIdfRHhB6BxBanBLD","9pC1cLC","rpC5WVT","hqCtXVQ","nmCvWzBH","7nC3WvBB","7lCxWLC","tIgkCCC","3au8BaGIiB","lcs9BqBLFNKD","jZ48Bce","1Z29BSd","rcq9BGC","1c8gCnBXAXeZUnB","hY09BKMLUIa","nY29BGB","5W2-BiBOQOLIoBc","7Xu_BgBACX","pS-_BkCI","rU2gCuBJUN","lPmgCIO","lQmgCgBA","_ZkhCEVXF","zaogChCU","nO0gCYGiFmD","9O0gCWA","la6gCGK","5aoiCMHAdIH","xgBohCWGQa8BG","9mB6iCqDD4BpBqBD","vbshCWc","vduiCUBITSJSB","xrB0hCPc","9sB-hCsBJ","zoB4hCwBIGa","lrBkjCyBJgBhB","hsBwiCPA","xsBwiCsBU","1gCkNkCqBCUgBqBLGBUuByBAQOIIiB","rhCuNWJ","t7BsUBkBGM4BO","57ByUMF","74ByUYG","x5BqWSNFbKN","z3B4U2BYE4BMK","j4B4UQA","hvBiWMCCKiBGDUcqByBUYY","nxB6XOTWFKTYJ","10B0WqBakCM","t1ByXSJGT","noB2ZwBO","jpBgacJ","7pB4ZYI","vqB-ZUF","3lBiamD2B-BSdwBjB0CdONabEFe_B2BZmBH8BGYVSXwCG6BdaJ0BtBgCV4BD2BYuBCcXaPyBAmBLIJqBEuBPUEcoB-BBU","3mBkagBB","_IwrCuC_DClBnBZVvB","nIsxCxBLUlBP7BCdUvB","7HoxCLE","xuBqjCLHgCjB","3uB6jCIP","vuBqjCBA","9uB4jCGC","nvB2kCKLAR","53B-jCaI","z6B6nCMZYRCRkBNFnBWH","h2BikCeK","_2BmkCeD","_vBskCYK","_wBimCeVFdIB","z0BqkCLaEOoBa","j1BskCQB","nyB-lCoBE","zzBsmCsBN","prC6lDUJIpBYxBPhBfVKLBhB2BjCNb-CxCsBV6BrBCVHNUxBJtBMdgDfoBdQRHRQRcPAPSFoClCqBbCnB2BpBXZ","h4BwnCxCK","t8B6qDOV5BXDNS9BYnBrBlCUbEfNN5CbnBB","3hCqgDnBGzBgB7BKTQjByBU0B","pnCslDGWtD0C","znCwlDKD","xrC4lDIC","ttC4oDShBPbCJ4BX","xqC2oDTJ","lrCsoDnCM","h8BgsDLFCf","r8B6qDBA","p5BsvDR7B3B5B","z7B2rDNK","h4LswIHjBgBjCoCfaTiBA","8kC2hBQtB","okCimBUJQlBD3BITRP","-kC2hBBA","ogCylB-BO4BkB","6yB8yB8BjCoBL6BxB6BbyCRqC_BQvBBpBMhBNnBILmBJ","mkCimBCA","-jCknBIhB","2yB8yBEA","i3Bo-BhBFJH4BvDlBjCrBfTtBvBxBJVIT","0pBg-BJgBKO","qoByhCYlBBXRbmBX","04ByhCSjBBfZpBPF","63B-9BXK","4sB--BKCSkBmBS","2rBq_BiBL","0qBk_BiBG","0pBu_BgBJ","gyBo_BiBI","6uB2gCWHmBdqBH","szBu_BFQmBgBPIBqBkDoC","izBw_BKB","ikBwhCoEC","-hBwiCSVyBJ","memiC4DK","2b2kCoBLWxBSR","hEyiCQKCgBMG","nHskC4BHcrBSF","y4BwhCCC","04BmiCBV","uI4iCEiBoBM","gDqrCwBFoBVmB5BiBXO5BTbIrBLbYF","8KojC-CcMO","6JmkCiBd","63B6kCcXHrBIR","24BkiCBC","zC8jCkBI","jDikCQF","f8jCc4B","vBkkCQH","rIikCkBK","4PikCcOXUkBUegBEgBmCG","mOykCyBP","4awkCeG","kX4nCoBlBwBHCPNFchBMB","OqlCiB2BPUSoB","D0lCSJ","u3BykCMI","-2B4kCQF","qW6mCMEAYOC","oU-nCiCjB","yDqoCMGBQJyBLIFQ","uC6oCkBP","iC2oCME","yB8oCQF","gzD-xClCqBEkCeqBEU","gyDq3CTRzCV","4uDi2CnCa","wsD82C5BJ","2qDy2CBiBNI","mqD83CJB","8pD63CZGRoBbO","2iDs5C1CD","ggDo5ChBOViB","0nD25CtBX","mmD-4CvDO","o-C46CTR","09Cm6ChBS","y8C46CHA","q8C46CRSVmCfO","-nC0-CxBH","isCk_CzCZ","upCq-CvBK","i6C-9CFB","85C89CZkB","izCggDhEEpBddF","4sCg_CVE","i5Cg_CHB","64C--CTUXGRuBJG","k1CwgDtBV","2zC6_CTG","y2CshDZhB","41CqgDTG","20FwnFoBgB","g0FwqFARhBbqBtBOD","23FunFeA","-1FwoFaHOVQD","w1FovFQdcLvB1Cfd","s0FqqFLG","qzFktFkBOIYae","mvF-2FV5CKzBWpBPFIP8CtCJNwBP","suF82FaC","utF8jGIFHPgBdCrBJX_BvCLjBQZhBtCIjBSVqCR","-sF6jGQC","ysFkkGMJ","onEq9DRpB","2mEg8DzBiCBYVM","qoEq9DZN","wnE88DGMNC","woE49DBX","uoEg9DDK","msEo_D1ClBPX","gpEq9DPO","qkEm_D_DZjBC","m_Du-DbWX-BbQVkDNG","y7D8kEhCVpChCbvBbJDZND","80Ds_DNE","u0Dw_D7BE","yyD0_DhBIXoBG8BL0BKqBR-BEWcwBBQfYCO-BsC","gwEk_DrCjB","0tEg-DLgBhBI","g5EqgEZL5B5BnBF","k1E-9DzBuB","wxEo_DHBGLJL","kxEu-DFMdK","4mFi_DfD1BlB3BB3BX","ygF-8DVOBgBXM","i_E4-DnBFvBd","q8E09DRGpB8BtBU","gyE0_DGX","myE8-DVM","wzEs_DNA","izEs_DhBI","6oF0-Dbd","-nF29DPK","unFg-DTB","6mF-9DJGIe","muF0jEvBRXVJXQdJXjBHrB5B","qpF89DPY","0wFmjEtCO","yzDmtEOGMc","oyDkuEgBJKT","20DkuEcqBsBSIWTsBaO","s0DouEKD","i4DkyEWKkB8CLiB","s3DwyEWL","y5Dq2EoBODmCYgCqBqBmBgCiBS","w5Ds2ECB","w_D4-EamBqBQ8D8Dc8BsCyByEgEsCuBgCCUMMWDsCSqBekByBiBgB2BkD0BeeekCRQhBM","g_D6-EQB","i0FyhEJP","4zFihE7ByBnBS","21FshEbB","60FqhEXI","62FyhETL","m2FmhEPG","w3F-yElCLfnBJhBStBRrCeTAhBoC1EItDGHRd","i3FuhEHE","u7Fg2E3BjBRtBfV","k4F4yETG","w-Fm4EnBXhBhBJV","87F21ENK","o9Fw6EeLgBjBEPPV","6-F63EJM","64Fg6E2Bc","o-F-lFGHLPBXQdDXlBpCpC9B_BpCfREnBaL","k8Fw6EkBA","w6F86E0BL","u7FglFYQYmB","q6F2lFkBV","65F2lFQA","04FunFQBW1B","w9F4lFYG","-8F2mFKbIB","8qFmmDEMRUYWdOBkBmBqBSyBeQEMbwBBqBccsBf8BqBPUpBABmBYgBDObMESUI","8jE4wBxBVCPJFKhBVbpBVXhDXLNVAThBTEzCY3BQTF3B","27EoFQBgBdWD","u6E-EoBK","65EqFUL","g5EqFaA","82EuI2B7BEfKH","q2EsISC","4wEqTiBdITD3CYxCORqClBgBfDpB","4vEqTgBA","-tEqWUNOlCYL","ytEqWMA","2oE8ZsD3BatBWL","4iE-YiDgB","y-D0gBwB7EYdIZcZaH","knEmZeUUC","6lE-ZqBX","ykGoZeQyCO","o8FojBmBzBaxDexBFnByF_B","8vG4XqBMgBkB","mtG6ZcrB6BV","ssGwZaK","wqGya8BhB","woGiagCQ","ioGmaOD","8yGkZKAUsBuB2B0Ba","myGoZWD","w8G-acd","s7GgbkBB","82Ggd-CxByBN","s7F8iBcM","u6F4jBeb","85F2jBSC","g2F2nBwBtB4BhBUvB","wwFwlBoBW","utF8pBcbIxC-Bd","yyF-lBaMAYMI","4xFmmBaH","s0F-mB0BY","4zFqnBUL","-qFkqBwCH","4pFgrBmBb","unFgrBqCA","smFqrBiBJ","ylFsrBaB","ugFi0BQDoBrBcLrBdFlCHPcXUrB6ChB","wkEowB8CK4C6CiBKekB","8jE4wBUP","2sE00BwBiB8Ca","ksE60BSF","q-E6zBkCI","04Ey1BgCb2Db","q2Ey1BqCA","ixEw2BoFd","4zCraBPalBsBjEMvDOrBBdhBvBRpDTPlDhBLLAhBOjBHrBxBxBJrBbdChBuB_BCnCerCrBjBI1BHPIhBJNxBPLNCPb9BFjBcZSpBNRQ1B1BvBfLhBbbtB9C_BhBHPRONGbN3BkDzCWpCHzBc3BVVdxEhB1BHvCVxBAlB","6_G-aCpBpBF","y-GuZXS","69GgaNA","uiH6drBpBNvBJF","qgH6aPE","yjH0dXB","6iHydLI","snH-gBpBhC5BxB","okHqdVK","gtHmkBfXKtBPZ_BnB","6pH-fdSvBO","g7HkqE4EmCyCMKaFclCmBJKDUA4CeaUC","6vKw6DyBQ0CC","21J2uEwBbefqBJYRKdgBpBcjC-BnCKhBkBvB8C3BqItDmC7BoCXON","u0K-6DOGCUQMoBIiBc","g0Ki7DOD","w8K27DOA4B4B","43Ko9D2DdiBT","kiLq7DUW2B8CYMwEaqEJ","2-Ku9DoBTkBhBiBN","kpIoxEkDLsCacB","shIk0EkEjB8BjB4BT","ixI-wE4BQsHO","wvI0xEyBV","ggJqvE-FU","m6I8xE8Dd-BzB","iqJ6uEuCMuDJuCecB","-lJ-vEkEjB","guL4_D4Cb","60J6uEcD","ozJ4vEyBd","6jGg-CsBqBoBgC0CuBwBG6B2BSqBYcQG","ivG-lDQUGsCHuBmB-BAMTYGMgBKsD8C8CkB","muGgnDchB","k4GyxDoC4BqDK-BoBEWbcF4BhBSDSCIUBCQQIeAyBSKexBY","w3GkyDUR","ggHw8DjBE","8-G08DVSFWYKQWgCA","uiH0-DYKWsBcSgBG","ohH8-DmBH","wzHm9DkBCsC4B0CIkBeHeZO","kvHukEWPyB5EsBbYhB","yoHggE8CUoBkCaSMYoBM","4lHihEgBF6Bb","25HyhEhCN","03HkhETQDoBlBQCgBWYEaOYWUYOgCKSiC","wuK-_F-BW","8uKkrGarCbjBCtBLNNBV1BtBTLhBEPcZ0BRKP","uwK0gGYH","ynJqtGcQKU","mmJivGMhBgBV","8sJqsGQKY0BYSESUI","qrJ2tGUZeR","kkJ4uGwBASK","4jJoxGILN3BSL","8qJ2tGOA","4pJmuGkBP","mpJouGSB","4oJuuGOF","4gJuxGqBQ","m_I0yGaLYZ","-iJgxGaI","iiJ-xGcd","6-I0yGMA","89I8zGenB","swJuvGBK","0vJ0vGYF","4wJ2vGaC8BsBOB","qwJ4vGOB","m9I6zGWC","u7Ii1GWbiBL","m1JovG0Ee","8zJixGBpBsBP","o3Ig1GgCJwBQWD","y1Im2G2BlB","00Iy1GeU","wxIw4GwBTGnBUVaL","4uKkrGEA","4rKgtGqBhB2BZ","4oK8sG2BW","qmK0uGuC3B","k6JiwG-BakBiBeE","65JmwGKD","qtI04GmED","mrKitGSB","uqKytGYP","0jK2uG6BHcG","8iK8vGYlB","qiK8vGSA","k-JiyGmElC","4xKogGgBOyBCBa0CiB","mxKsgGSD","k3K-hGQiC6BkEBkBRO","82K0iGIV","64K2pGlBL","03KqpGjC-C3BeOMBmBQcFeQEBmBsBoBVeWUhBqBKOJE","m1Ky2GRH","00Kq2GPiB","k0Ks3GFJ","-zKi3GHgBIQbmBRgCRO","-xKm8GZC","knGqgGLnBLPPF","8lGs-FrByBNiCVaPuB3ByCFsBhCiEIYiCuBFkCSkBBOLKGsBOSEgB","knGqgGAA","gpGojGvBRRnBGjB","2tGsgGRH","ktGkgGfuBPI","0rG6hGfC","0qG8hGzBsB","iwJuNWK","8uJmOmBX","8wJsNKMMA","4wJ4NEL","oyJuNcQ","yxJ4NWJ","qzJ4NeUKU","kzJ-NGF","g1JqOUWWENYeG","y0JgPOV","g3J6POIBUIUwBcJQIK","62JiQGH","w5J2SSU","i5JgTOJ","o6JkTKOFQSIFWkBUIkBcMPQ0BsBKcLGKSkC-BoBOsBmCmBG","i6JqTGF","qkKqfiBSDgBMGCcSIiBqB-BMwB2BUiBFGmBQBOiCgBEMuBI","qkKsfAB","owKipBsBuBUcEcKEOcEYyD4EO2DSU","-vKspBKJ","83Ki3BMoBHOGKHOCcHIKmBDUVUGaNIgBoBHmDI0BuBsCAUMUHSIYmBwBkBuDHG","63Ki3BCA","87KouCTE","o7KsuCbmB4BSUYIccY","iqJ2Q6EvC","ypJ2QQA","-kJ2YiBR4BNYRmBjDDpD","gxHmf6BIgD-B","kvH4iBeZM7BSb","m5HqgB4CC","w3H0hBMDOZcL","6tHsiBqBM","gtHmkBUPFbMN","k2HohBsBM","61HshBKD","m9HigBuBaGM","-7HsgBoBJ","ikJ6YcD","gzI2jBkCbgBXUbkBpDWV2I5C6CxB","-gIkgB8BEwBU","6-HohBkCjB","mpI6eiBA","8lIghBiBbeFSXYL","orI0e8BUmB2ByCYkCgC","oqI6egBF","qkI6gByBG","qkI8gBAB","89KwyCKI","0-KyyCkBSCSuB8BmFc0CD","m-K4yCOF","kzLwtCkCD6CI8Bce6BG0B","kyLuuCQHQV","4xLuuCMA","8sL8zCMHElBaLYhB4BnBObUN","sqLmzCwCW","ipLq2CqBNKNXFHNOTFXOH","2-JiEOBGWOE","g8J6GsBhCeHMN","-hKoEgCW8ByB6CASYBkBWC","4_J6EmCR","46JuGoBM","64JgJUPYzBSN","y1J2IoDK","01J6JHhBGB","kyJ0JiCY","4xJqKMV","qxJqKOA","mxJ8MQJR9BGJ","-0J8JIA","m0JsKYP","s1J6JIA","m1J8JGB","yvJgM0Bc","8uJmOAVUbCT","6qKyHOcSK","6pKuIgBb","6tKqHSEGQAURcEaIG","6rK4ImBjBaJ","yvK8ISODaaeWK","suKuKMFOnBMD","gyK2IsCE-BJSGmBmCgCwBsBO","wxKsLGBBrCMH","i9K6KSASOeyBoBIP2BAYeGOOPoBO6CRwCoBgCUO","u7K6MUJQnBQN","gjLsYuBYSaeEkB4BeG","wiLkZQX","-oLgaiBEYgBCkBLMY0CFMbQkBoB","goLgcQRCpBMD","-rLqgBSKMWJiBG8BMI","orLshBMdKD","ytLqkBYMoBBgBagBE","ktLwkBOF","iyLqlBmBIYW","yxLylBQH","o0LgmBkB2BSuDUeBUVKIUoBKIM","g0LomBIH","sqL21BNNGbTzCVZLE","uoLixBpC-BjBqBHWEamBwCCqB6BiBISX8CeoC1DsCBcWqBEcjBiBIczBcFSGYXUPsBcOcqBTYOgBLU","83LguBaUBIuBY","y3LquBKJ","gyLyzBTBjBdlBBHrBTB","muLixBnBoC","-sLqzBtBlB","wrLkyBDUGyB","i2LizBNJPjBjCvB","gzLkwBEmBbMGqBNS","u6LovBUCHeJUZM","i6L0vBML","yrLq0BFB","srLo0BfuB","25LoxBlCO","w3L2xBtBsB","8iLiwChEQ","6-KywCZgBDe","y8Gt7DXfvBjE","w_GlxC1BJBbRLQ1BmC_EyCxCyCpB-B7BQdAnBnB5EEZLtBlBxBErCbXjBtBxBjDvBnClC_DhBvD","y8Gt7DAA","whHvwCBP1BL","4_GrxCHG","8iHtwCNL","uiH5wCFK","oiHvwCRD","2hHzwCFE","kkHnvCLBTZBV","ijH5wCFM","ynH__BTfP3BMNJNGFJNClBafCVXZIfF7BStBjBrCjBZ","-kHtvCZG","unH__BEA","soHj_Bdb","szH7tBsBPERlDzBVlBbPLvBlBtBKNHJtCtBpB7BdFFdWfFTIJhBlBCZbJHP","8yH_tBQE","8jH8DKtDZ5CbblB7CIjBiBhCGjBgBZYlCWVEhBgC_D2EtH-BlCiB3BS7BcPkDTaRIpBFlBgBZOZXzBIZbvBATfHJLCVdBJJAfaP","0nH4HENRbAjBhD7B","kkHuDHO","-hHmGiCc","0hH0GKN","ulH2GmCiB","glH8GOF","skH-GUB","gkHiHMD","61I3rGVH","k1I_rGtC-BLuBlB0BF2BnBqBA2DLG","4qI9-FzBVfB","koI1_FlCgBrBwDrBgB","qvIjgGvCGfP","6rItgGhBwB","mjIl6FpBB","8hIn6FRe","4yF5_EuCqCyBFyCsBkBCkCa","oxFt-EwBrB","u9F_7ESqBcK","y8Ft7EcR","-lG78EWMiBqCQM","skGj8EyBX","shG_7EgDD","8-Fr6EMDQX0BX","ipG_5EaQCSoBQY8BBgBtB6BEQJYKmBB8BQmD6BsC","moG55EcF","-4I1pGXHrC5B","khJ1oG1BHb3BnBnBrBB","-7I_rGjCabwB","6qJlqGCHJLfTvCArBT5BE","8jJ9rGnC-BJSEUJE","2qJlqGEA","itJvkGnCtBRbBzCQX","2-JzoGVDJJLlB9BRHZnDDnBN","02JlsGlBqB","u1J7qGxCA","8yJ7qGhBYP8BJK","gxJ9nGjBA","8vJ9nGzBwBZ2BLI","mhKvnGNCtBrB","q_J5oGTG","4oKl5FKFDRfrBAbPHDNtBZZlBlBRBhBkBlCDRbfInBLDCfNdTVTD","miKroGfc","-nKj5FaB","2rK_vFRZ5DnBHLDXQxBRnBsBlBGRZdCJID","28K_iFhBhBlBE5CLvDtBvB9CZTlB1BxCRU7DXJRTrBG","gsKlwFJG","ogLp8EjCEKzCJhDfxB","k9KtjFNO","yoL_8EzBblCCtBJ","qjLj-EhD6B","4tL_3EVP7BPdXTpBiBjBANVTVB","qpLp9EXK","mvLx3ELJAPRA","ouLr4EPM","8wLr0EIJPXL_BVN","yvL73ELK","iwLp0EaB","yuL3yEcTNLiBR","0tL3yEeA","4rL9sEc7BefIjCRFMT","sgL_rE4CDcuBQM","m_KjrEmBb","s-KhrEaB","-lLl6DGNfPtCpCedGTTzBZNRddCnBP3BhCvBTW_BSRLjBBrBOVYF","8qL1sEcH","8qL7rEAZ","ilLxqE0BG","wkLpqESH","6nLhrE8BA","2mLrqEkBV","2qL7rEGA","2pLhrEgBZ","qlLl6DUA","8rLtvDNnB1BfDtBlBAtBdKpBXlBRjCZRKPNJID","6gM19D0BF","q_Lp7DwBrC","wpMngEmBHccoBOuBqB0BSgBgBAgBSuBkBqBKiBaHME8BqB","wmMl9DMDYvB8BtB","ulM7-DOMIgBMK","0kMh-DaZ","wjMn-DkBG","uiM79DiBL","o0Lv4DyBC","uxLrvDmC5BSZElBHjCMdXdBfUJ","w2L74D2DW","61Lt4DWN","--Lr7DMC","o9L74D2BvC","g8Lh5DoBG","m6Ll4D6Bb","8sL5vDgBGSoBME","8rLtvDgBL","swLpvDiBB","6uLnuDyBhB","s2Mz2DsCiBYcMkBTkB","-1Mp2DOJ","o5MtyDdI","q4MlyDxC0BPSCWmBIQcwBiBgBgDNSaSeC","q7MppDOaDgBjB-B4BC","66M9oDQL","u9M5mDyCB","o8MvlDmBpB","ghNtnDcCgBmByBJ","ggN7mDgBR","wnNhpDWE","ukNvmDiDxC","kpNvpDUGkCqDUKSF","moN9oDeR","kuNvmDeFSKDaZQSoBmBMMiBecMeqBSa-BSKnBuBiCmDSQ6BEmB4BQKyBA","itN7lDiBT","2-Np6CkBJ","o7Nt2C0B7C6Bf","qpSmhJMGSkB","koS-hJmBX","-nS-hJGA","r9Kg-KOC","6rGppE1lB6D3KcnBL","6sG7pEfS","xhBkvL6ChBXxBBrB","riBivLaC","93BwsOtCzELnCZ5BJ3CY9EKX6C7CeNwBFYT2B3EqGlD-BvBOdcPGJTfMZgBjBJpEqB1EKfkBlB2B1CXV5BXRfAnCkB9CAbFnDvB5CJlCe9FgBhDJzBGlBkB_CEnCRX3DhBEfQTmCd4CzBSRY9BnBfGPyBL","2gI3iJBPZRXdhBLLN","qgI7iJME","u_HrhJhBDuBVQV","0_H_gJEN","4_HthJJC","-9HzgJ2BL","ghIpuHXtBWVLjCuBpBNxBUZPFsCjBaRMXPX5BJDrBHVTFRnC5CjDT1CMnCrEpJEvDyC9DW_EA5CFNajB","8yBq_GAA","8yBq_GAA","70I43NKRCdV3CRVhBXDPqBvBBzCKpB-B9EZnGLpBXlBgDzChBTrCpDiD1DpEpER5BhBJ1CxCNrBGjB","smRsnKjBGNOZA","i7Q-sKLHNnCrCrC","83QioKTelBY","i2Q4pK3BKnBF","izQ8pKfURa","ysQovKLELPfPxBARLFP","wxQqrKLF","kxQkrKnDkD","8tQouKXE","ktQsuKRc","q9QorKTBVV","g8QwqKHS","47QirKRC","m7QkrKHGE0B","s-QgrKVH","29Q4qKLQ","o_Q0qKDE","k_Q4qKLC","4-Q6qKLG","8mQ6tKLa","wmQ0uKNJ","kjR4mKUU","2iR6oKSZLjBID","-jRqnKIIFO","4jRsnKGB","miR0oKQG","yhR2pKUhB","4_QupKGiB","o_Q0qKFTWR","wgR6pKWG","-_QwqKSV","qhR4pKIB","mhRgqKEH","sgR2rKALPFALTD","mgR2rKGA","o_Q0qKAA","qgRisKDL","gkRgoKDI","gkRgoKAA","8jRooKPF","sjRioKVc","2iR-oKLF","qiR4oKNcaGGSYCEOLOIC","gkRmrKUD","0jRsrKMF","ukC_sDNXQd","4rFx-EiBE","ioQytKcmBkCKgBe","ozQ0qKmBAYQgBC","wxQksKSDcnBKD","q4QipKOYiBYS0CQQ","s3QwpKeN","g3QypKMB","m2QmrKazB","qwQqsKmBF","kuQgvKmC1C","otQ2uKcK","isQgwKYLOd","07QwrKWiBKC","86Q2tKSHFpBMT","m9Q2rKSC","08Q0sKSd","i-QwrKkCG","49Q4rKKH","4mQ-uKQNCZ","4lQ0uKgBK","8jRooKaC","2lR4nKSE","2kRqoKgBR","omR8nKMN","qvQ25KGA","6uQ46KQhB","-vQw5KKSoBG","wvQ25KOF","iuQ86KYD","kuQw7KBT","wxQo6KAH","oyQw5KYDKWNG","gyQk6KIT","wxQg6KQE","8yQo6KFD","2yQk6KFKMO","8yQ86KkBV","u9N8jBMZN7BgBKwBVcD6EiB8BFoBTuBKUFUGwBwBoBQYDGdgDZ2BUWWewCSMoBD-BcOBMN","2mC27DhBX","67Dm7CVNXCVPdDDIDHvBgBPWSsCSOBOxBGfRTUdBEoBVgBvCqBnBGlBqB1BANIRmBFwBckBsBcLmBG8BHiBOoBdW_BBVQTBLkBrCgBbWBOWWOGQLcmBtBQPWWkCqBiBTc1Ce","0kD86DbB1BnBdA1BZLALqBZKZDLXnCfAZrBfJzBFDPKf4BNgC5BuBbEjCPrBWfCzBZZDFSOQ3BwBpBFnBXnCG","4vF81DcMIa-BW","i0Fo4D4CGKmBHK1BILJJOnBInBbNGQqBxBGHIesBO4BAmBIGMFKSjBuBfNNMUqB","6uF01DQKOB","6yF43DoBQ","v0LkuFFJMxBFX","lzLwrImBRIXDTmBZuB3BBhClBjB","vwL6jItBGTLDPOXDTtBhBFPEjBMNjBpCGlBc7BDJnBZNnBbdVtBJxCuEqBqCEiBSwDIkBhCAZ-BnBMvBwBnCf9CjBXF5BchBuBPoBIOFKZuBVSRb3BCdsB3BJ_BkBzBGjDSnCMAEJALRTH7BXhCQZQDmBOeFkBfQpBmBX2B3B2BKyBJ0BdcbMCEPoBDkBpBIb-BzBf7B1BrB5BZfOXJHrC8BnDdTOzBTVNQlCFRJNpBTHJYRG5BNZZpBMzB1BJAdML4BRQpCMrBFpBWFrBbRbYlBDHPQZhBJhBd3CANOTFGxBNCTiBfFtBgBfC1BRKfXXCfsBtB4BbQXThBlBCFJMxBFX5CYnDHzBMjBFnBmB5BM","tkM42JUhIXxCUjBkBXmBtC-C1BcbuBxCEXkBFaKUDiBfuBeSC4CrEHLtBDbOdDLRLtClC9EZZWPBXgBxBuBtB"],"lake":["gnOylIYBA-CGWaBcO-BoDRgCC4BLSPDnCzBLjBchDNbbRdAZjBFXGdUX","o5Og0IdhCBb1B9B5CzCLZ-BrB8DgCyBkCcV8BkCMYrC4BlBQFIMU","2sIt8KMXNJDdMJyBBETdDOBEPrBGUvBJRQlBiBGCJ1BLPlBWGSJeOkBBMHZfgBCMViBNtBXDNQDUhDgB1CkBKLY2BHcKiBoCkBABXSCKHHPGJmByBICCZLPcK0CiCsBkCeYMCLXTPLbWK6B2B8BOkBgBkJsC0B4BQ2BUDQcwBoBuBYqB2D8BSQUGYXyDA4BXtBRAZNRBNKKoBwBqBQeFoBVIDIsBmCDmCXgBvC2BbJvBrBPKlBP1DeVFCWpBsCCeMNEOPqBCiBoB4BEaHanBkBTAXXLAfQTY1BCRLWRBVOhBJRhBPB3BJR_BfxD1FTTFYNFLvBbVThBzCVpBvCAJOHZtCvBTKVnEpDpFhC3BhBMJYMQFcaaIIDfpBlBALFODHHdHKFCpByCqB","-yInrLPpBPgBBoBGIeDYSVlBRJ","m2IxjLQQUEMLJZORLD","0-IzlLgBiBiBQENXXGNtBV","sgJlmLUEGIFCgCeaFVFZbtBL","k7B58Hf0BdMCSSYJ-BLcGWPQLJLIBaKKRe9BwBJSPBFXHCpBmBZFPUhBQRWR-BNYPGhBFHTYnCbD1BUHHRmBhBJgBeNGKOPWlD2BKanBsBVKTPgBhBW7BTOd8B1BIdMNFCjBanBmBNgBxBFLwBvCFJjBBRZFnBK3BbSVjBSPGYWDNNDxCLFLdKAoB0BH4BgBQEXSRExCORFNUnBHdKAGQSbcPKMKLGSFScAGKSFqBeBYLMUMUkBUEQaafTpBHzCZnCRZGLNdBfRZOIMFHxBYdOyBiBCRZUdkBGKNgBQiDzBFSGKYFELQAASPUIaeDLTKJMSSADOYBGQIFClBMASqBKZMEGONOKsCR2BTSNoBQiBoBNDRIFDRIHOeFS","quB7vHExBNLZATYDYYOYZFS","-yBpjIDRdHbeSBOkBCLUGJZ","y3B31HLRROFYNfPADcOwBSLaC","86KjqLXTVUClB7BoBbBnBZHRGNRT_BVZ8BVJhBmBNCMjBVPLIfHTOPPXGcaLcRQBTZZDTTNATIJPtBEXUFmBQoBPCZIAmBYsBBLGCW1BPTWAgBsCsBOGOJSnBQDuBC6BgBMDQzBBvCxBbFdPXTJPdvBlBrBCflBZHbT_BCLOHBDVNLtBatBVrBElBrBZDzD1C3BTKBnBnBGLcWGQgBGcHoBeGJP1BOPRvBpC1CjBRnCTPNGHnBfKdPPHf_BpB3B9BRKKKBWDIHDpB1BNnB4BRS0BwBcgBoB6CuBTgBSoBiDoBiBCkCeSBJX3BvBFV9BxBQBGRgC6BpBnC3ErEHTkBSsBqBaG2CwCOAlBpCdLxC5BXjBaHgBK0CuCqBiCHjBYsBCQNDwBoCgDkCaMaDPrCvCrBVXQDZX2BQae6BJqBgBDtBEJWEKLYrC_BrD1CxCuExBUOoB2BG0BMcAqBUgDL0BG2BkBiB6BQYQDkBWYJUEKiCOgBkBuHwURkBxBaWAJS2BTCmBLa","mnKtlMLNbDiBwCOJ","2pKzmMhBxBTHHGDcSsBFqBS8CmBOLdenBX1B","uzHxxKfFBKMORALULHIZHJJEZZXBcLIbcVwBEYMKWMEiBbNPpBGVdZJNfhCgBHUzCCUQDmBzCFHZFBIQHANRRWAXMLeA9BpBVBBLEgBZMJDQPLVGPTBELeZHFMNNNLGCORDALXAGdGFKMCTWWYKBNQGcHLP_BFZTbrDSbMAESLoBSSAfOGR4C4BIuBNVNCLfAUNXpCaODcKYeBiBdWjBrBQLDBLSDSPaAI1BbCBLvBhBNIHHGRHVeGFOaIEaWDMZIGIWDIOSGEGPIEaaHCUKJmBMHOekBcW0BURDZODHRGRaoBK3BLDEpCP9BNIEPiBdHUqBDDPXNcESYEJPnBiBgBIDBPbVOnBdFMJyCcILeEOTUIDdPAINJPpCGdRmCRNJXE1Bd3CTtBbsBIUOSDfVbEpBZXMiBKzBFEGHGZLJEOKLI3CbLLKJoBHBFbTPlBPBFbjBhByBDJTJBjBMANQRbTf3BNMasBCWRCdTFNlBRIWUKEMPWjCrBELSDAFlBR2BLaMOW0BafrBjBVaFKQIVSDSSFTiBJKYFWMO2BOIbIIGoBd8CMW8BKDLqBPRPUBeOSFhBTqBXSIHSKUWHmBKQOIDIHHROKRrBUDJhBKKKBINGEHLMBGNpBVHLoBKtBZmBA0BoBPOMUoC0BiBqBHG1C5BeoBsBSNI_CRKKgBEEKYEKQXBEGLKYGwC1BELcEwBRTP3BBMLaBUMwBIQFNJSNDVOP7BDOJPNIPRVCRZpBXJAFeJINDdVhBmCPEQ-BeQYcIEHPdVAXPHLYAAHbPsDdkBuBSLEGHgBbFGaJOKYXFJUQCAMqBKdGRFASFCfPJOUYFEXLTGAGkCgCmBIMHDXeKUQqBFccNaNEDY9BvB3BMSOBOdRTBNNJOLJUeAwBIGHIlBPaiBgBOBUgBUyBQXPRhBIPMF8BgCWMNeSIDOdFYmBDWfXJIcMNepBORWWGEWTDHiBTZDgBaMTSfEQUFYRQBMSFHQxBFGKVAMKHGdJuBiBHGbDdX5CtBRBVGGwBXZCeXCSiBULFLUCUJeKBKWKFGfPjBQFUUKLQUAPaMFQcLSvBVPESOUoBHaTQhCMEY2BLFWLEzBBAKaUSHeGiBvBESKNoBJRVICkBcaEGMiBIKOCoBvB4BzBkBZgBtBaVqBTALQvBQlBDBL","0vH97KVlBNQZIPPdDNOKiBUAIIJCEGSOdIPTXQZLfIYMBI0DDfiB4BTUtBVX","0tHt1KTHBPNLENPBATTTjBIAL1BLrBqB4BW-BFQO1BDHOqBgBYCQOMDIX","2zHt6KUJFN4BNuBfxBzBVAHGEONBQcLU5BEHIMDMkB","2yH19KUPGKMVSIAhBYKIpBnBEReVO","gyH3jLOsCMEBaMhBUaoCfZrBZLSRDFTEPSQQBYRFHpBHF","q4HtqLIPBOQEOgBwB6BGFmBDEKSDKMQRCPXRgBHKNHVGJNPElBFLINLVOLeKEOiBDjBlBNZKJhBXhBxBpBJYmBH0BWOMkBvBTITlBbkBJTrBTBPIAaRHjBErBuBlCiBIKJKKagBamBIaUPe","khHh2LYUfILSVDBfaA","iyH35L0DoBOUrBJLMiBcxBVPIXNpBEvBxBTJiBHeUKDTTaH","6rH_3LLOGSYMFI7BHHNSAOZJReH","s6Gt1KKFNsCVWJaIIOLIKMHCiCLANpBNQBTJEPiBUMUBWiCJJFUKWITOeYMZELgBCWGLKCTiBHqCVtBDoBNPctBM1ChBPHX1BlBAeddRmCFHMhBLCXXRIIdFF5BTTOOmBuBILa1BaEWPgBqBoBCZIEYuCNEnBXIfnBbJKQYFUJAJTfOLFCNiBXLCAjBOVoBPVRB9BPHBLLAJMQgBXGLlBCnBLHbiBCbbFNNQJVHeNtClBAFcFALTDKThBXuBLGTLPKHiBSQDEZTBWPKhBXZfGKHPNCVhBDJUFFAXrBpBeACFakBUBYTKtCJTlCUPWJDYdoBVpBVwBBmBQBNOTRBCbWAEPfRoCDQZFNbBNLFNQPdLHUjBGRJDbLFKTISSPKkBmCVGZbhBcHCPTNqBJQPMflBVENkBCTdGvBbfTCQYDGjBRadNVqBYckBOCJdOfLRmBHOWJKTAJMOeeWiBIKDNHClBf5BcFMSCsBeMQcI-BjCpBbBXLFG2BoBUoBOBHUhBCGPbLKDLZTXVBFPFoBOiByBoBbHTGQ4BA2BsBqB5BfF_BJHLWGSJaEgD6BOOkBjBVTCDKKUPFDGWWPWXhBFWPTPEOgBWWZBIWWEQPOKHAPiBdCImBHmBSaKDSjBBbWPFuBQuBXmBBFFaSDCgBkCqBfN5BHPaMGQLMCBOVSUoBRGFMyBUKHJJWJGeOIFIlBHBKxBEIeqBKTkBOED6BMjBMEHWOQOVuCYYHJDERKCiBQcDKOHQuBeUlBhBVBTgBtCSJ","o6Gv0LOSIVWCHOWUBSdPbAJdLIRsBJCIvB","23G7zLOQTSOcRQEgBxBHFmBGaUOCMJBnBbAlBUTZZULmBaEJfZCRUQYzB","g_H7hIULKGKcDYMAIaoBtBYDSTMQKCqBVWakBSSkB4BuBAcauBH2BrCWJBRhBnBHWRHPlBHbfhBLPCFMF-BRlBTjCPD_B3CBJOR","-9HpiIhBbPrCrBNfENJVzC7BzDpBxB_BfXfAlCgBhC0C5BuDnB8CBOmCqBmBMkBOoEyBsCUoCEeLgBHnBZ0BJ2BLIWkBLKlBLFGG6BDUNS","stHxsKGiBNPDMPTXKfhBLeHAG_BiBWCWMI2BLWNKVQWFtBcJVRHAEMTJHNWCILOIWDDQmBkBOAPcXITahBQLBPR","qxI1yLYFrBhBaAVzBtBXgCFCLICUUPEFOuBIeoBByBjBapBV","36BghDMSNQjEV3DGNS7BiBPVjBDrC0DfcgBxC8ChEWLoBDwBhBuCB","9lI3_EWLAkBaQoCHQUFSdUTiBWIBWdSLABSPIIUbILDLVxBJbhBCJSDqBpB","inCh2HGYEPMKNqCE8BhBoBiBQYAGKHSMGtB8BZLNId6BTOV8BMaRqBGeX2BHqBbwBLwBlBqBVkCLqCjBUJFnBjEejCcrGQ1BWdazCSNIrBODKpBBhCOZkDnDEZchBQDG3BGQYKIONJ","_E-jCIQhBAHSPAHLZMVLjBW5BxBNhBhD5BNVOAAHZ5BzBlBXdYE8BuBWGIgB4BmBwBG0BUcwB","qiHv-KCaFCZtBLWOQdElBTFRLEIgBFGjBXRBOY4BiBUERfKFOMCYWaPIWIRYfdQcHINFJzBdPlBtBTFBLXDDVPTTJMQlBCJDCTbPVIRHFRQEIPA3CMJMDCOSQZOGwBHaWEeHPjBYIMvBdIWXcMBWQaWMMTNJQFUKAUWDEjBJTDMLEpBPrChDMCYcSDMeyBuBThBGPgC2BWkBXTDMaUQ2CKDSiBCLeF","q7C3lIKPDWPO_GgDUWlBc3BE5BZQZSFLRjBCLRQFLH7BShBNtBAFJMNyCOkBlBaJiBQiBDOGQaQCGzBIauCDeUaPmBHaTUK","wjG52KdNXIDmBXCRoBoCeQSdCdNTILUnBCHIIMTKJqBLICUSATWQkBBOTCCYGGkBlBKUmBSOUfTXEJJRuBpBMJeuBkBaIMbYIIHLV6BWYkBfPIkByB0BYIGKJEbJzBlCLOGkBHE9BxBLCdRNILJ5CPNLGFblD0BsDcDeOGHXnBOBOTI3BFVlBjBDjBoBIcvBDLmBjCcVGXNJCFVEGlBMBMWOGeVFXMNZN0BAGRFFOR2BZIEBUPBPIHSKUFIUI","i1F1tKGiBkBiBiCDBgBQWHcXxB7BCOQZAENVXJdTHPQVAOJAdgBDkBnCgBReBATjBNLpBJFKNnBRDNIFaMKDTJOPzBVoBDWRLZLBUfDRTLQRWBLRtBTFLQDuCcIbVXgBHMNGboBRhBLIPLVAdZbJDEOhCCDO3BJDJUJLJLCARXnBYZMGNUUwBSEGhBIBMagBIQZJRCXJJUDGVUEFgBFGJHBOMqBMjBgBoBERQAkBdJcjBSKKaLVyBIKyBQOdBzBMDaQNMJoBUCKSSTmBKoBHIHNHXtBPLZYfTIN1BhBYBiBWKFkBKsBwBIHHPIbZTFRGLHXQQDhBPZoBVAuCIEYXFLSBdgCKYUQTELUG2BTWsBUQmBSIGatBvBXHHPVCINNFnBINMSKHEnBLPUVTbCtBNEWMGIUaDQSjBGjBUgBafAXSMCASReLAdiBTwBQWcGCGXEIGCiBHSLBKOUKgCfNU5BaMQSTEKPUWuBPQRqB5BW","oxF1tKYiBvBDNIToBDPNLT-B_BanBwBNqBGgBdDUDFdkBtCabeBcPUtCIFKSIBaVGV8CPDM3BK","w8Gx7KLWbFJUHLRABTlCjBlB1BBwBZNNAHQKKDiBIKYIHLGVMBKMBUSIJyBCWOSvBAXLV1BROLPXJNVQIGRMBEPA7BVDFjBKAMSgBGQUgBAEpDWMGMHIkByBLIYkBaMIDVlBGDSMMDUWAPbPKRSASKgBuBCmB","g0EovChF6CxBwBhDCVKRLGf0BEqBpBuBIsBlBmBLWjBwCnBKNiBSAVTRoC5Ba3BoBIkBYViCzD2B","uqHhhIU2DPuBQyBFWhBnCTNJddbVlBOrCMHsBC","mjGktGMiCrCJ1CnBdZPnBRFnBCIHNhBTRIDoBeOHKMeJqCECNLIFRgBAGbgBdbkCFiBacUGSY","1Qs_BOahCHpBWlBDUC2BpBjBbEJgBOLT","8X7tKNFQyBHcNPAjBLZWtB","6Z_4KLoDIoCXqBDaAwBMOA2BQ-BPBFRXhDpBbJRKxBeMBlBSGEHUtDH7BPTYBDLKB","11G9gHtD0DTGlC8BANqDxCiBtBSFoBpB","jlKs5HxBQfPVVdKFDMJDFHBNQ9BjBTCNMpBErCbjBKbLFTPDhC5BKDUMWc2BiB4Dc4DbuBGONHNOCMJMiBRIGQkBsBSKcL","wkH9uKLDTYHBtB1BaqCJKZANrBhBNMPZHZlBBFgBACPYHBeSNIfFfXPRIPbhBPLPUfNvBUAFnCZRLbNHLxBuB2BQCbOYKOSOgCD-BICOTKBSK0CKRGCePNBTtDKLMcSUCKU0BqBJuBIqBCTOFGwBSIDIeIOP","qRhnIT0C3B2BMAHYNFDb6BxB","sRjuII0CNFDXL1DfpBDjBZrBERiC8CUyC","0kD3kJTqBVAJSNNGVbKTmCXDlBIKSPUGUJMScRBCWRX1BFXWJHXQNHJVYMQNOEkBVcKKFAXQNNjBqBHgCxCsBXHJoBNKdaBePGFFJXLGPYJMwBLahBcBW","kwIrsKjCIbWTEtBPXZSJ2BckBPgBBIJXPxBHR3BPDLdOVOQQ6BSaYCwBasBf4CEkCSwBwB3BhBrBDrBT9BM","klI1iJIGJKnCUDMKWTBHdNCT2BIoCRWFEIZH7BLbjBqBjBbJuBA2BJMA3CHNIPUT0BLGNtBBOJiBLQV-BeaDETMHYM","iiM-zB-BkBFeLWLEvC1CbLnCFzBhBRZEhBoBfOAKGKiBaUMAF5BmBkCuBO","2sBxjKqB4BqCgBKHDLyBoCGWFKV3BlBNTR9BVdbJfrBxB","okC3wJuBIRqBbEAkDRVXBCLQCIJNpBxBKJIOYbLJSJHAZTbjCvBNPATOGStBLDOJOGcwBcCgCoBQa","w4L5wBFpBdjCNrCaEQXKEBQqBkBkBgDVGFoBhBqB","0iHqmHMgCH8BGSvBgBlBCd7CItBPJC1CsBFUISckBK","hW2pD_BgCEiCJW3BqBZiBImCdcBOewBFCTRRpBMXAtBbZPjBqBGiBT-BnCHlBGZ2BtB","2Q2xDJ8BzCuELkCMDO4BR8BrBNLNBTDUZGNHGFVLiBfHjBMDJRTBwBdkChC0C_E","8zC9uHjCgBBepBhBUrBaJ8EMAI","0qCrvHlBCWb2COXU","siB1wJV5BWEgBLNSMGRKGmB","45J_WWIXKHkCzCFqCRCrB","vqJr5DtBShBiBBqBLABSRAKWlBJ9B8BAZYVAPdNgBLyBEMHCtBkBTSjBUB","riJjlEGIlBMDQNIIIJQMKhBBHHGXLKCPEfMDBRHHHIAPLJQPBlBcXGILcKyBFOQQWFAM","piJpzEA3CcEKHEOPuB","45BrkGCgBXgBB8CjBgCDiBLCAfPCDdSTLFMddCQTHRMNM1BURJTaVKCEYSH","kqCv5FAcTLHMHLJIa0BRHRZRgBJlBZVZnDCbkBsDKHDRQFBxBgBwBgBQ","uf_6HGuBXpBKbHrBtCvCvBhBTpCPkBK0CCMQGO6BFmCS2BDQMuBZhCVPEXLRIZLXQBELZzBLpDhBhCoBuBKDEpBNjBKNBnBINKCFWImBUSIHDjBQScMfGEQXyBIoBWWKakBWiCmCOkC","4tBr_CEeVOToBL7BNBAJJOFXXAAFkBlCQDGEPS","uYzoDUHVSA-BPAeoCDIPCZPOXCdJAFjB","n4Il1EKuBZAIdvBnCkBLGiBWS","6nB4qGkBcB2BTWbHpBnBCRUb","-nHqtHzB6BJLSlBDVQRfZINISUZhBVPAJVgBvB2BAegBoB6CTsBNRZB","2qHquHVyB3BoBwB1BCTZRSbUF","1-Bz-CiBSFIzBDKxBKDWMJIHH","-sC7jDQwCbMKMHGLDCTDILNALIFGIELA7B","kqI1rLNAQcRIBKSiBbPLIUUDEPALJJtCHJHaLDDuBLIjBjBBPULFDKPXLBLKJGKExBgBDDHTJDRREBRTHJRZDBRdFTOHZbR6CESkBsCuBYaIegBDOwB","orG9wK1BSASJGfhBLDFR7BbCjBURMEFKKEkBHOPUCeaDERM_BRLKMQVBOU2Be6BD","2oFv9JAgBXQrD7DGxBSASWwBa","uhGntJGSXCNNHKOQDYNHIVLBRWNAPNMBLJCTHCc1BiBNfgBES6BlBSTSQEHPbRQFBYda0B","2nIroKqByBFKdVnBJKhB","45J1hM2BiCAOfnBrBRGX","q7JvhMIWzB3B3BlBwBQ","qxJ78LWKPSGWVYZKKSVSNBGBRPrCZJHCTTFC5BWJMSUbQQFWIKcKQRmBM","6uIx1KLeGMTIdHdVVf0BEDRSJDNVBfZsBGWS","-iJhhMOkBByBV0BJlBJFOLCXpBXANGJKDIBFCca","m_IpgMqCuBA6BjBRfBUjBFRnBVIJ","onCt8KVCMMHIjBD1CkBoB0ELDRjBTLnB5BBTQKewBD3B5BvBBlBkBwBqBG0BjBGNVVMCqBaTjBfPWBoBoB","--ChrJIsBFOfJhBiBZNHXZMOf4BIWlB","yE34IFuBboBe2CHaZjC3BlBNAXeRIQrB2BxCKAAyBMQQTWCIjB","lP5pKwDL1BSjFDTOtBlBWCWSgDL","88Bn6H7BCSRyBJDZlBNOHOAaSDLehBIiCOgBNerBeCf","ghCjvHGmBZMKhBRRNDhB7BNCLSBgBbDDRKBEZODObQFSSS4B","y3CxyHcY1COXTFRkBNCRThB6BsB","y3C5hHeW_BBROSWYKMUhBCDSJNGNrBrBCJkBZBGMK","kvCrgHGwBNjBXPCYgBuBCmBRHrB1CHCJgBIoBTHRjBfVhB9BQFNfGjBQwBBmBGKWHQKQNDbGCUQFGMWWFOMQH","mH7yDDuBLQJlBdAENUFSODL","g7F1_DajBeEIJbNNxBUQQLKeKXgBGtBeUGQWdWMQEoBNANTENLXPHIWHOTGDT","s9EzxDOJRkBCchBmCFDgBtCpBxBFZQMCVKIID","qgGn3DJefAmBwBNGLTlBLbWIfPTNWC6BFFD7BMTVZsBQJDGLOGyBLwBTEY","k-Fr-DcGMc_BgDDFqBlCBRPN","yuJpoFGWXsBPpBKVPBOV","yvJ7xHQmBPcPBLTQlB","k2Kh-HsC-BHIhBHHKCMdKAoBfZarBXTNdXBVRPGEOTDrBeHHGL2BrBmBASJWhBODuBQXQYK","21K1-HKBRHFPbmBkBkBDT","o_H75GkBY_BwCNMLBBbQ1B","8pIhlFMWPqBZCTNFVJAFLAJMNkBQ","6qI9uGKwBLEXAJNhBNeRHPGF","ihHjuHoB6BrBHvB7BKF","qzD3oI5BAXcHYAyBHdRHnBCUKVUHDMHXJCLrBHLOMQCgBLfzBhB3BNKmBSazCCcTVjBcJAVhDLXQDRfTXpBpBZHBCOxBBHMmCwBUACShBAnClCfcdJHONFrEYnBFRNLVwBOyBDJLYLIcSIIDDPWbmBIMNXJoBLGPbnBMHQFiBaYkBYGYdGfqBCciB2BDfnBUPQeWUkBCkC2BIBDXaaNtBGNnBlCUfCsB2BwBULGELiBKOMIENKAkBGaqBY3CZvB9BZXXBNWTFLERlBDKGPUA4BWiChB7BAPPPQxB3BJuCLS1BQWAWeaLKBsBVMcSiBIL7BIJWqCaQEeQcTWHwCSeyBeuBJuBI","8jNxnBmEWmBF-Ce0BhBArBMIIoCchBYFPUOGYHiB8BqEsBmCmBOYPoBRARJFbZHdMNJLjBnBETZVEnBbRI3BDlBNTUXdrBRREHHrCLHSdTVCrBRZT","s_KzoCPtCdhB3CGebWAAZUCApBeNDRVLGpBUTQQQZOuDKHOYBiCoB0DKgFEaWgBBQnCnBfxBLtB","o5JtxIRMnBLZgBDMKMNEHQUQOgBZTXCDPpBavCBjBRfAHHTSVCyBtCEnBYCsBlBWlCH7Ca2BcYUPaMSDQMLEIMWIU1BIUUCCiBPNDKmD2EHKXlB","sR3mJIMToCAsDdvCI7BvBhClBVTXpDzCJfA5Bf5B1C3CEnCOuCackBY6B0CEOLeIcQSkBOuBCCjBXdLjBJDKHKG4BoCcOJaWsCkBkCOKSF","8uO_LUuBRiBOgBfHdWtBKJKDWrBoBXIVDxChBXT3CDlCkCvBUNQHwBHKnEyBFaMkBSNqBLSdIIHWoBatCBbaCqCbkCAaZmBCyBPSfsCImBeCeLCGhCoBFemBJBQNBPMBMzBUKHIxBHzBGnBDJTMTHgBZFDEnBOoBKPgBhDJZZHyBhBmBlDBfVTSV7B5BSFdbLvBaK0B3B2BeqBLMhBdbEJMFWiBMP8BSenBLRsCnB0BKkFZkBnBWtCDnCNbnBpBIXcgBWK0BsCoBYgBuB","o8M1lBiBqBtBTjCyBwBzBPxBvBBfiBrBHpBaNBflBzBf_ChBrBCzBbpDL9BhBvBFtBlBLC5BZeVCbIFYEwBkBWGqBAUFQR0BOwCqB-BKaHUOyBBSLCNnBPPTrBVGzCYVaUL8BcFqCMDkBkBDmBwBoBGeoB2BYmBqBWGUU","_qI2rH8Bf_BuBDSbeDSMSrBwBHJYpBFTMX","jlKgpInBGjBYVuBBbmBtCaSYJ","_jKglIGFiBaaRmCsBAGvBZbD0BwBOiCkBwBnBZT_BbVJTbTPGESNF","voIgzHKCdBdbpCAVkBSgBDMFNFmBXdAtBhBJmBXmBASRuCQ","uhHj7EISDQpBBAWHZsBRLLRGXJFXVFdkBHPqBlB","plCvnCHmBjBuBdYjCe1BqClCGlCzBvBDtD7BILWIoBzBTZODBLMLX3CKlBSBaUQBiBTSdcNHjBhBPbORPFLArCfhCuBVoE9CSoBC6BNYIObYCOUWuCWqBNsBShBOZmBN8Ce2BwCEQI","xlCznCHnBzCZLPpBQjBcPBZqB3CqBzC4BImBwCY-BuB2BFMPCvBoBNURoCTmBvB","2jP6tB2CaViBpBRrCAdJnBS1BTpBlBYROjBpBjCxChCvBKXRVCKjBnBiBvBKM7BNPRAjBmBA7BkBVJjBPiBfWnBsCrBiBcnCDTWVKbJlB1BBcUCSXGLuBXXGTVEHQGwBJXLQBRJWDhBQTDRlBNOLdTLEAYLELDLfRuBJJELnBBBIfJAK2BUOOKiBVSlBfUAIV_BVjBZZDhBMSMSDGIJKOiBTBdTVcFRKJpBfDnBfFKqBFIlBJ7BzBeFYhBaAKKoBT0BC4ByBQRQQgBHTfhBLWFARGBQMEYMMOnBtBfHjBQHsBa0B0BcuBD3BDLbBGZgDaYBOTBVKDYSKiCbdJiBHbFCPoBQaOEAMXDDkBkBFKGAWOBKdcEGRKnCdpCMZcFeIWKYkBFKVLNEdesCuBEXQAmBqCaMHUIKG6BSJGhBQCwD8DQE6B0B","48E5nE2B1CSDH5BUTWAYyBwBnB0DJ3B8B5C-BJQnBHR4BPYfU","w9E5lEFWdOGSRa3D0ClBuCErBnCDGRTVgCToBXqEnEWlBgB-B","o3PgjHWgBBsBOMqD6BEJPhBDxCQkBuBqBasBwB0BMIgBBPW1BWNWGqBNkCTFVVtDP1BhBzDbRXB7EGRgClBCRLfhBnBBlBhBbWZQA8CiCgBmBGK"],"river":["2hC4sCqCwB2BB2BZQkBmBGkDtBaKoCL-Cb0B9ByBP2BUqDLOLCjBgBVuBhCmBLwBrB0CJ6BuChBeOKLUUaF6BKYiCqBuBsDEwBsB4BKkCUYsCS4CXkCU2C6B0BUsBsB0CHsD0BKLaEwCsCGN0BQemCwDwDoBY6BAaeY6BaKPOYIGLGacJMQKL2BDyBMkBkBMoBgDSiBiBST0BFiCKwCTuBOSYsBGMQ4BEGUkCciBmB0COgDJ","0xBkqE1BOrCCzBnB_BVzBMSYVK_EIrDqC9BlB5BEHZ7C5BBVrCANHnBOxBVdAZURFdSpCLPKKaPwBlBmBxBGxBRbvBdGpD1BlCId_BVRrBUETZDImBnBDCYrBpBFeTI1BTDdXOdPAoBZPpCCvBZrCJnCeJQvBB_D0BhCC7BpDtDT_BzBrEB1BKhCPlC0BHapBaJWB8BQoBPUGWXiC","luB8tE1BWpC-BFoCXWhBFvBnBpDV","grBhlKPd1BPzBpBhBzBzD_BpBIhB8BpDrBvBBdiBCqB","i-BnzJhGjE5B9ClBJ5BEZZH_C","o4Cv8IhCF_BrBNfYrCN5BnBhBpBY7BPdUtBVRdzBnBLdLABWLCvBRtBENdtBbAXaxBFNrBR","grBhlKyCkD0D0BegC","i-BnzJ0B4C-DyBW8C","y6C79IkCf-BDQpCyBdwBhCoBBuB7BmBTK7B","q-LsxBCmB8BQyDiD","unHwBlBXBXOVsBZWhBZfSxByFvDsBvBsBD2DaaSuDXUcoBSiBGiBN2B0BQ0BoBoBwBGqCNyC0B-BSSoBUEacwBNaGiBoBoBLiBMKmBgBgBIxBaPEuCMRuBGnBeImBmBrBOBFjBiBAMVSCCiBqDkBUmCwBCWaWnB0ByBoBEalBUCMfQiCUSWAELXpBQFW6BWGqBN8BGYZkBLeOgBmBgBGIHLpBYIeLhChBKL4BMGVTboBeBtBSHOmBWOoBtByBG4BLKV6BDEXTP8BCOdsBQgCmD4BXGWME8CN4BauBqB8CASYBkBKEsBdOcSKmBjBkBJOURwBMemBvBSODawBoBKzBmCIEYRCZyBIUmBrBWGON2BiBQHUMUmBWKqCEaMAkDiBmDyByC6BkBD0B8BmBTWdH8CyDpBiDmBOKlBUDLpBWGGNkBKGQ4BYOeCMJBKapBUUaoBKuBbkCmEeHOzBMUUDuBiCFwByBDYcTkBgBEWXOMSBqBsBmBQSHOawBWMJcEcfWCyB-BDgB","37BiiD3E1BvCE1BgB5BKTQ7CyE","5ek-ChBsBlGkFxBOjGLtCedY_GuDPZDlB5B5DVLPxB","_pC8mDxBB9BgCZBZePPNMDwFf4ChBCJMHkCvBuBXJd5B3BlCHtBjBhBVKzBiCXA7BlBtCFnCUPqBJHJMG4BbuCmBoBJe_B6BFmBK6BUiBFoFOKBmCWiCXgC9BwCEsDvBoCR4CXuBRgEgBqCCiDQJKIuBmCVKCYjBexCqBDgCbgCCa","7wDuwFVnCqCvBTZmB3B4CB","qqIzsKwCc0CfqBnBsCCmCU6BqB","u3I1tKSXuBR6BB4DcsC2B6EiG","qqIzsK5D_BnBpBzBAxCzChDlBHdpBjBHnB","-P_yICiBiBqCE-D","-P_yImE1FMvBoBP8B7B-BQYWyBCMzBJ5BOlBL7CSNRlB","uNx-HoB_BwBNQpD","zsGrjCgBsBIiD2BoBwBEeTaMuBLkCBaKWrBkBNe2CnBWSQgBJCScaP4CqCiC6BXKzBUKoCHQONkBUQgBEIsB0B4B2BLaOQ9BqBFeS4BbmCa4BDgCwBaBGQaA","pnF6iGYzBLrB7C5Bf9BBXYZPnCYzBH7CKhBdtDrBtCRvD","luGs-DbqBWYEqByC4CqBiDgBY4DAGSeMEUaEAOcS0BsCsBcIgEyEwBWwBgDuBemBkBW2BByBWY-BkBmBsBuEqC0FK-BVgBxBcnB8CjD-CxDyB1C6BjEXlCcaoBUuCqB8BfoDqC6B0BSIwB","5qI-mGKW4BYYiBuBGIOoCWAO0BcMaaARgDGMQDgB4BPQMIHShCKxB6BXK9CZLNvBBbf5BclBFTLDdzBEZlB_BzB3BDrDnCXGfXrBLLRXCxCvBjBF9C-BhFhCjEFjEY_CR3BkB7DBvEkBf_BpBtB1CCJVZG9CVfChBcNjBhBwBnCfzC_D3CmCrBmCnBEDQNBtC6BxBK1BJ9CwCPqBtBmBtDXzBpBHjBKVRROVrBWnDXTLZ1B9CI5BL","9jMukG0BUa2BuBmBORYYgEHyCY4CHoCX-BsBgCL","ikIsV0BESQZ6CHyCdiCQgCNuB","qkI8gBuDwDkBQ8BAyD9C-DiB","ywGymBoBLMPNlCWtBwCNuBEyCnCuBNmBhCaCOLWnCiBfqBGE6DcaCkBgBUEaqCsBkCLSb2CfOGGNoBYwBBwC5BenByBRiHyDgEH0BmB2CnB6Cc","giGg6CcdnBlDDhCrBlCclDPZhBABTdLpBvCKZeLUnBZHBN8B_BiBNRNjBQJ7BRFAX6B9BkBhCWOkBRCrBNFLvBjBLCP4BrBKhBgD1CEtBWPMbkCTYjBOxBgBJHlB","4rGgtBOPHtBYtBK9BuBbGPeOkBF","uP77KlB-BbI3BuBdiC7BgBTwCAgCgBcQiBgC2BFkCSiBZoBNkCkBwBA0B4BiCGmDwCkCqBwCa4DA6B6B8CYoDesBqBK-BuDEeoCqBMgC","woF4nCLhBYbdlBJ1BQhC2BzDf3B","oqFqoDeNXVSTTtBO7BX5BYxBRf","8a13GsB5BiBNcnCchBElCNxBKpCkDpEBX","6pF1lK1CpBhBlBUuBNCISzCX_DrCbjBJf5Bf","giGg6CTKlB4CEgBLciBcFaTGoBYIoBaoBXiBmBcWoCnBcO4BRuBkBAD2B6CoCLuBuBqBNgBuBkBSqBPaBkB","hhJslF2BC-CqBOyBV6CaeiDPwBWckBSNFdSLKb4BKMoBuBoBSgBuCIkE4BoBHSQoD8DBeOMJWwBIHQWEBU8BqBQFEUqBFSVEQmBa0BYyBEqBwBsCMMOLKGQ0BO8B6CAYSCoD0CmB0BCkC6C4CiCmDuB0BkBQGWyBS6CkDDYqBSYoBsEkDSoBaSFWUIAiBWmBCoB2COuFkCSlBYM2BdKrBUL2BKgBkBiBQMmBV4B-BOeHyBWC2BiBWIcJgCxD0COmFwB0BoBBkCcoCF","whD3We6CgCkBIkC2CuBUe","goDpOKQZebmCF2DecjBa9GStCafLdtCvBlBzBOjFDtBvBVITVFZXHCdXPAjBnBdRhBTATkBTAXrCjBJpBOLFPvBYXRhBqCfIRHvBarBR1C1CPOTLJ_CB3BzCbErDrB7CvCEjBTnBtBJJbXDIZbXN3B","62B5pBDPRKxBVdvBIdrC9BXAZlDOflDftCEDN","0qBx0BTUHXpBejBhBjBMHQNNhDIpC3CArBZIhBVTKdbRrBI1BWdHZqBzCqBLoBfBRchBL3CgBjGJhBIvBNVjDrBKXXDXdjBKHXfHCZXIrCjBxBSvB9BPNPKVbhBa7FtEP1BpCGzD7BlBCRUlBA3BxB","ptIwvHURGrB0B5B4BhB","r1K40H2DwC-CU2CNsCIcImC2BuBJ","12HuyHUXO_BV_ChBjBjCdhBtB3BQnHH7CuB1CF","nlKq5HuBEca4BI0E1D2BEcLgDkC8BsC2C0BYLFNSPQUmBBUPyCaMSoBHgDhB2BD-C1BwCAsFcmDXQbqCnB0C5CgBHMjBwBN4BvDYB","_tLi0HsDIiCnBsBJkEYegB4CuBgGP2CbqBG","k8ElHPKHmBoBkCS0CiBqB","s-EzHOKwCtBS1CkBRaO6BFaQiBNkBKmBe-BBqBLMlB-BjBgBLQK2CDeNiBrBWAGTmBXkDb8B1Ca5BYSoCtBwBLkBfkBGe7BKEsB1BmBNKLLR-C3B0BlEmBhBAhDrBjDAzBPbMNpBlDK7CsCxCxBrDvBAGRVzBxCAbbfFRbxBFlBvBBxBlBjBtBJhBlBUvBnBfT7CvCzCVFnB7BhBRVlBpBBzCjBlDa9BsBtBB7BUlCB5C3BhCJlBnBzCP9CtBzFRvC_CVvBpBlB9BbhB7BdO1CJrF9BaxBBjB0B9BWpCgBPWjBiDrBahBGnDR1BQvBkBfTtCQhCTdETfjCHtBM1CmB3BJlD","mmJtmKRoHPmB1BW","04In5JgC3B4EgDmBCwCzCAlCMR","mmJtmKI_DkBjD6D9DYtCoB5B2HgBecUuB","w9Jt-LWEgBoB-Dc2C_DqCM6MqG0B0BqBuCiBqDEsDlB8CZKhE9BrC0B3D5BVERiBUgBA4B","osK3pLLoBlE4BxB0BlCqBTBdVvBBd6CKgBZkDxD-BLyCZCRWNwDjDyC","piEmtCC9BVfP1EzBpCmBlDX9BhC1CFX7EjE_BLdXETbRCP1CbhBIHXbN1BJ_CkB9B6BPgBTKDSjBa1BOzC8BvB-BxG8BzDTjDKjCqBTB9D4B1BAdMxC1B9DzEhEbrBCzBevDpBpFDlBSxBAjE6CvCI7BX","piEmtCOOgBLcKuC6DmCSyCqCWkCsBiCD8BqE0CBkD2BgGDkCvB6BFe4CqEI2BLoCUgBO-BXgErBgCZULyBxBkB1BCXST4BK4CbaOcFSO8B8DgDQAOlB","kqKnwHCmBwCD0BeUkBMqBFqCO0BXSJgBKwELM4B6D1BwBWaQ2B9C6BpBCTNJO3BMBiB5BsC0B2BMyBoC6CGsBNMZBPiBhCWhB0BG4BlByBvCkB3BkCPNXAtBkB3BmD5BqChBUwBcFanDgBXCdfJGvBuBM4BnBHdQrBwCTRLvBbSVFnBlBHdRBZbdSjDpCBVQLJR_CZ7BBnBhBXFZAjBmBdH9BS7CPtB1BtCbjB7C_EiC9BKjBFvBfrBMjBVNQhBJFMnBQZdLcpBJJaLCVfnB8BjBOzBftBhC1BnEnBjBlBFHxBlBvCpBVVbtEpBZZHvBpC4BpBEFZxBHfqBlBO9BV7BQtBPZlB5BL_C9BnFV3C7BT_BXd","_tLi0HjCJLLpCDzErB5BWjBR7CgC3CkBxDNrBXtBG9CfrBCREzB6BpDuB1BuB3CwD","pI2kCBTlFnDzBT","vYi9CMpB-BP2BnBuJzC","pI2kC4B0BFyB7CkFO6CVqBuByDLmBVW1Ba","6iLxhCftBpB3DL7DrBpGXhB","s8MznBrDtBvKlBrKtC9BB","u5L7vBNPL5Dd1BVL","41N8RefKlF2CvHA5BhB7DYXyCZ8DzCoChC2HXkBNYZKfRvCpB_CvB3B","ijNjnByCUiCBcQyBFqDsB-CA6BiBuCWsBA4CyB","muL1hGbBZW_BdZOrCTzBuBTiBGMfQJ4BPWWYAUpB8BKaTgBGSPKALhBAnBOAPnBhBfKtBf7BULQ9D6B3C0DbEhBXZC5B2B_DsBpCwBX6BZIVsBVIJNNCd2CS0BdyCEyBeeDYSIoB8BsB-DWEYkB7BaNgBKwCgBwBO8BFuBS-BoBaU-BoBsBHcgBwB7BqBiB6CSCFONWVExBTRUNuCaQDYSKAckB-BJK6B-BGSPFCKaUIJoBqBgBOgBkCTAGWSYkCiBFoB2BEWe2BAF-BcSCNyB-BsBIuB2CeBDOoBmCLWTGCWX6BKWTgBQCCsBbOMkCRWUOFUmBIHUsBmBNSGWSCcoBEcXkBA8BPIBQ","6iLxhCEsBQEQ0BqBqBQ0BkE-D-CY6CkCmDQeJ8B1BsBB","miM3sBjBChCpBzBAhE9B","s8MznBkDNyDe","44NxhB8CE4BSgElBoBKYmBcKY6B2B-BDwBYkB3BUHYoC4BC6BegD","41N8R7BQX4BZYxCC_B8BjBEhDiDtC6B","krLx8GkCkBXMBeoBOWDUOLmCRYM0BJe7BJVSUoD2BsDC8BVcS4EJ0BWeAoB","xiDmhCLzEjBZLzBVdc_BVPGVdlC1BlCF3BbXbDzB5BLBjBlD5B_BzB3DnCVPZhCiBtBFPUlBEfcXJVWjBKnBL1BcxBJ3CMXVLEARbHMzBpBLLrBfKnBXIPdLDvBrBzBiBvBVzCjBf1BYMtByBhBBZlBIhCwBNDAVmBzBPVpBBhBqBN1BPLzDSfhBvBL0BjBZLvBaPDRtBxCjDcXFXhCcRLUhBAjB9CRvBMAV0BJSNExBLZRLVOX6BhBAHbSzBDfhBEAsBNaVdOjBVVHdtBDRuBbUXFnBxB","0nEIgBHyBSqCgCoBGIX0DhDSpBBpBmBjBW5BlCzCTtBQvCNLORHjBzBvB1BrCtBXpBrBFrDrCrDbDxCtBRCZb1BEdlBrCfDpBnBnBfITJAZTP3BF5DxDjBAlBUnBFnCenB5BYlCVlBCnCMTTlBxD7CfBzBYjCbfBNVNMPDdhBVARbcpCRLQhBPlBtBKbfAVlDBZLbOtCRZWjBGnBVjBUnBEXNrBAlBXFxCIhBnCrBfxDuBjCNRQ1B3D5CbrBvE5CUpBN3B2ChCUhBO5BD9BgB3BEtBqCpFV1C","hgBmcdS1B2DfOLabENmB5BuBXmBB0CVSXwCG6BdaJ0BtBgCZoCYuDVcP4CVmBE4BPWCcqB-BBkB4BWyBJgBhBuBIIYuCEcF4BpBgBDgBGQYiDEuBYWhBIxBEMIFJRSVyCC-BiB","rvCz4BoCR4CqBgCPWI6BToCiD","nkD76BoCkC2Ba-CNsBWwBC0CjBuBCqBZWGqBViBiBuBHoBS","hgBmcsC9DUrD2B3BCLLDclDjBTMR1BpFKnBkBNWjBdAtBtDKdLdjCtCVB5D2BtBGPftBxBXzClBRlB_BmBJdvBO7BPZrDjBdhBhBnCdbR7CpD_DsBpBpBRFdQZNTEd9BtBQfPLAbXGDdjBLAbYHhBdQvBnBfuBZNrBGZPJUVXlBINzBLApCzBJnBvBBdhBLhBxBnDjBjBbVWXRnBUpCpB_CJrBEzB-BTGRRjCIvBP5BC","96C1yBiClCsBAYRoBI","7kD72B-DwDqBU","8uK17He0C2ByBUwCYe-BEiBhBiBMgBdiBISRyBaoBVmBc4BHyCWcOwBkCyBB6B2BiCiBCYNC3B-BBSaQ6BeoBHiBemCXkCgB2BJ4CUiC9BFbaLNhBY5BHPbDApBUtBpBtBATafwBAmBbuBhEBVmBJsBzBIXLVUlBuBLqC1BiBI","4kEivBmBsBiCSkCqCiBMeiBSFwBkB6CaqFdoCA4F3B0CE0BxBgCDgBOyBdsBSWgDXsEM-BJyBhBiBRwBPwEUkCwBsBFaSsCRmBCmBqBwBQ4BXyBzBsByBiDDqDQqBQ2DDUTF5CmEDYiDiDSeCsBkBkBQyBgBQCUZoBBqBcasBd8BqBPUpBAAmBYahBcUY4BIIaqBaiEQkDbwBc8BXoCGkBzBWI2BgCyBGqCRYE4CwCMgBhB4BYkB4B2BoBQ4BHURkBCIqC-CqCoBAiBN8BxBoDpBMduBlB2BTmBeoDH8BmCiCA6Bb8CUsCuDqBMWPyB5EsBbYhBaB2C6BoCGwBiBJeXM1BNXILyBlBQAgBWYUyBsBiBiCKSiC2EkC0COKaFcvCwBH4COkBoBMiEjB0D3B","ipIoxEmDLoDYgCVoBQuHO8Dd8BzBiFWgFlBwCMuDJsCeeB8ClBgC3BiCbmCrE-BnCa_BwDpCoItDoC7B0CnB0BS0CCiBjBsDL2BhCkDjBcjBmD9BYvDcvBbxBrBFNLINLpCnBb3BNXtBfDPZYlCFhCVnBU1DZvCWxDDzBmBjByBAEZULkBSe8BiBY2EWqDL","xhBm0BeqBiBCWoB-BaUoBkBRyBe4CRAPwCnCSKHOQDQbyBjBgGSoD3E2CGkBjBsBJgCvB-BvCqCLyDpBkB_ByCboElDsBPiJRiBXuBGsCP4BtBa3BOEWV6BBQTUEIJVNYdDdwBAqBQSL2BEUMJYuCEmBQJQ","4kEivBdRHrB3BBrBZjCsBjCM1DLzC3BjC9DNH1DgB1CEjChBpBI7CNxCSbsBLsCfkBhDclBiB7BRdbjBCfkBzCY5BtBnCAlBR3BxBPQhCRnBOdFfvC1DhBrDvC9BN3BEZP1CJnCvBTlBbJNGIlBrB5B3BJVUdFNlBpBTdFbUVLILZH","i7L-xCFzBd5B7Bd_EBRahBGXoBpD2CDmBLIlCVXIGYNUgBUdUkBQEQcRaI","w8L-6CvDtBRGNWNHETPQRHLQhB1B1BEDjBbPTUUGHQxFzB","g8L0zCjDLZa9ImCdLvBc","w8KqnDBYmBsBWIO2CJqBcKGuBdeZiC9BeRyBpDyChCgBZuB","hlC93BiCnBWKcNGTRAAVwBZB9DXER9BTTKrBUFIjBnBrCnBPftBbH"]},"road":{"motorway":["llN2iIwBQkCMqBBUJ","_jNo7M8BX6BJU0BDO","ljN4gIUOYgB-CoB","niN8jII5BaPMV-BnBWV4BF","1hNwxJ-CCaMaWkBMcasDecL","3rM4xMZKjDqClEuBxCIhBM5BkBlDY3BsBpBO","h_MqhIH9BEnEMlBI9BoCxCU1BUdItBkC3CqCvBmFnFQxBwBtBDrB","l6MspIA3CJzB_BhBfvBnBZHL","96M4xHoCwBiCyCgBBaScESSqBQEONoBsBoBH6BpBWHyBlBWfyBdQLA","p2MohIX1B9BlCXJjBM","tsMklHxByCHcjBsBWuBASN-BCmBXyBKgCP2BfoBxCiCpEmCrBiCRI","15Mk8H9C6CtB4BTqBtBePaBqBKeaoBmBcqCEsCqBgCDwCauBFqDGyCiByBTeKQWkC4BoBN2BOUBoChCmBLeAkBbqBLqCaqDT-CCcXOBYKqBmB0BEiBS","p2MohIFYmBiCAmCSqBdsBBMQyBAoBeoCM8BHkBjBgCNiCQmBiCgDe4CCwCPwEUiDFYfwBJ4BnBkBvBsCbwDO6BDkB","72Ms0JSLQG4D8CgDgBuBRgCBwBV6BNwKXwBC4BPUEQcQKoIWkCWkEQiCckCR","tvM6pHjBD1BOPBNL","vvMiyHwLyByCamDFmBE","pvM2jHJhBIb2BpBWbDXfXMnBqCvC-CjFiD9CWHYG","lmMm9GpCVjBA7CqCRI","_8LqpFC0BrBiEFwBAUUiBIwBBgDVmBD0BiBkCCefkBfmC5B0BV4BzBmCAMsBmBBgBNmBJqCPiBL4BAsDhCoDO2EVqDVsBTyCbWVkB1BuB5BiB","h7Lq_FFlBRnBZlBhBTvGU","7jM8xGkCaUY8CJuBWuBDMsBYY4BU0BDiBamBQ8CYiDTqBsB6BEQIAiCMMgDLiCW0CAwBgB0CcqBYmBE2CtB2BhC-DrBqCCgFtBgCByBJmBXiCPaVgBFmB3BaNgBBYJqD_CkBNqB1BaNYdiBNYfMSFQ","19LqtFvBQhC8BlBgCdqDJoCGyCV6BJ4BemI","xiMmkG2CASKQWqBGgFV0DOyGT","jiM6pFkBAoDlBqCLQGIciBCoBiBuDFOPmBH4BjCkBC4BP8BecEJuBC4BKcgBOMSK-CcYGaQYsBUUiCaU","7-Lo_FwBA8CRgES-CD0DG6BWmB6B","h9Lk0HQfsBtBWJ4BrB4BVkC3BwB9CkB5Ged6BXIXiBJyBvBgB7BwBvB","ztLwsELmB1BwBzByCnBmB9B2CdYvBOpByBjBkDhBwBLeFyD5BmI","j7L4-FK2CNiDIU","vuLykGESJUlBmBXoBTKR6BPOrBK_BqDV4BTgBL2ChBaN0B","p4L22JJCJQH-CSWeW","72LksEaboBEeJoBMoBnBuBV","52L-2EmBwC0B2BaSiCQ0C0EKsBD6CK8B","3gLw5MlEUzDehCcTH7BGxCBxCnB7BFRARQlBEdVjBAhCgBjCZtBH9B_BhCbnBdXbT9BVV1FvBwBhCiCvBafoBFUP2CR4BhBClBSjBUVgEjCqCRmEzB","jpL0mLZW5D-BjCgDVsBHSMiBf4C5BqBHgBlBEHKLwBEYUecmBaMSgBiBIIQHeB8B1BgBjByBHY","xkLmxEvEnB5BxB1BRFTnBAXPpCZbjB","5vLkrIKIkBJIMqBOYQwB0BYGiFRgClBiDWQFabeK","7sLyrKTV7BnBL_B","vuLykGqBGcZQD0BY4BdoDZ6BhBWAqCOyBb-BFSPyB3CSjCQLWO","_lLy1FMQDqCRQ_Be7B0CjBUP4BVmBTuCpBmBBe","7oLwmEpBTbGBUUIKOBQVcMMAOhBmBNqB7BB","lrLmmEjBFbgB","plLk6JJ6BGOiBaEON2Bd0BNsChBsBR2BhBuBlBcdmFjBwBlBS","xqLksKmBoDCaSa0BkB8BSccwBgBEuBYkCAuCKIaIGaaU","pgLspKzDQ7BuBdKXBvBPlBC","lqL8qKtCMdiBL4BuCgJOUiBO","jpLomLSEkBhBqBEgBQgBJcCuBbmBcULYKPqBJuCY2BT-BTW","tmLswJQ_CTrBApBUrBDjCUlBTtBInCD5BM3CJd","hlLk4JGtDb_BH3BLP","7lL48IDdSlDL3BY1CL7CUrB-BzCkBxD0B_BIrCP_FIlBFrCmC_GyBtBwBXkBfgBAYRUA0BK4CiCiDgB6BeiBgB","l8J0sFX4BBkBpByCRgEpB-BdmChBWvBDpDdtBE9CbnCFnF7CvBRbAfMpBNnCMrBN9C1BpBC5CgBvDc","lgLwuEfCpBSxB4BVK","vzKinFdXTpBpBNtBrB3ChFT5CRDbURBzBdjBhBhCvEhCjDJZ","hkL24JmD4BoDkDeM4BJgBCcUkBoBcQ8CAoFaqCFeGOSQ-BOYkDoD2BW","5jL24JoBJ0BE-BH0BN8CauCNwBQwBRsBW-DWwBTYRkC9C6BTuCpDYVwDDoBf-BEedYFYGoBcgBKwCdsEWgDVuDjCoBhBUf4CnCgBtBcpEgD7FqC9JD5BrB7ED3CIpBSnBAzBoCpHHZ5CtDUjEJrBK9B","vgL89HiFsBsEG","ngLy9KYlB-BdyB3BmB3BkC1BoHrB6BI0CeYA2BV8C9BgBnBgBA","9_K-5MoBWUcgCCkC8BiBJyBlCgBBaZqDCeFuBdaCQOmDAeHWEYUqCGmDT2BmB6BO6Ba6GMoErBUAoCtBiCREpBKR6C3BmBCiBHyGiBWJqCIgBFgDhBmDGqBF","t4KyqEHCLUpBkB1BKFIEUJMhBG","t9KssIkCjC6CfaTSjCcfDhDoCnGgBfyCTITRjBCLUPgBAiBvB4FN-BkBaAoBT0CcqBA-CXyBZgBegBKaCoBL2DIwBRmBnBqBGWRkBGoBlBeJ6BvBYJiCHqBb","l5K47FwB4BcYwBUyBA8FgEkD8DwCOkC8B","zsK8sElCBnDP1G7B","poK04GAyBPUQeXuDA0B1B8CjB4CVSvCQlCwC7BYVcXORwBvBoBFmBzBiB","n4K4tIalBIlBNzC","p3K2rImBBgDM4CRmEQ0BZazBkBPYf2BN","j3Ky_HyCvB","v3J2rGXbR5BhBhBJ_B_B3DpBpBV5BbVlCzCG1BlBnCNvDbjBhBRHnB1BlDFf1B9BZvCXTvBBrBdxCiBfXhDL","3kKuuEzBGxCJjBL","roK-3GUzHoB9EIpC","noK83GFSMMoCGoCe0CKqCciCiCwBHSCMoBiBiBgCMWMKwCR2B-BMmBLmBdyCX","rnK8xJQmBJ2CPyBqB0BA6B8ByDIuBQaDUIeFWXIRW1B0D","xmKkuF6CQkBF0EjC","pmK8oGUCoBdiBBuBWsBPYa6CSYU0EgC","5lKoyKHhDkBfPrBMxCHzB","3lKuxKiBFsBGoCiBeRkBCYH-BceEsCJqCWYa-DW","xlK-nK-EFwBJ2BQ6CZgCWiCDwDYyCACNTfG5BaPQZgBbMbDpBdLFREnBevBAdLhCjBLFZhBjBGtCRdajDgB1BSLOE","5iK8zE4CiBgC-B","hoJ44E3CnB3BHxBhBrBJnCnB1CLhBlBvBN1CxB1BFxBnBtCGrCF","78J4vECyBOeoCQiCR","r4JiyEvBwBpB6D1B0B","38Jo1EyEiBcFqD3B","x7J-wEZuDVuBnBoBKagBgBCeRkBZgBfoEf2BdELkBSuBwB4BCSVmBUmBHgBEQqD2DSyB0DoBcS6BWmCuByBGeSsBGsDqBiCC-CV0EWgEiBmEmCOMWqB","v1Jp7D7C8DJgDGgBQW","n3JziEwCCqBM4C6B4ECsCK6BHyBvBkBH-FwCiBgBSE0BHmEtB","1kJmtHdLNjCbhBRrBhChB9B1C9BP1CvB3BzCJdGxBXJVpBHjChBhBZjDXxBChChBbCzDIT","72JksGeBuE3D-BlBqGpGWFoBCsCP-BlB6BXwCtCgBP4CL2CG0BLYTWhB-BbcbkDdqCtBiCH-CxBgBFUKS-BPiBEwBkBQ0CoCwBSgBc4BGqBHeGWMasB8BEUKuCyCkB6CceQgBkBgBUgBIoB","12Jo4JoCjBoDB","xgJpyDrBgDbOlC8BpBOzBmBlC8CX4BVchBSzEmBXwBVqC3C2DPuB","vpJvzDvEDzBoBzBSlC-BTGdB","ruJ81IhBavBgCTGTQvBgDfY","7wJ0qGPC3Bf","jyJy0KYlBMlBAPNbQhBTZ3BjBHLSlCcZAxBNL","vxJ2nK2BOmBLUTIhBOFgCO2BD0DS8BzBkCKqC7BiCdOEMUuCXkBbaF-CAwEcwDTcCwDsB-B6B","xnJ0-GV3CvB3BVvBBhCchEDfXVpCZlCvBRVtBnD","ruJ-1ImBJ6DK6CxB2E8BoBGsBJyClBqJLyBNuBXmC_BeN","rmJ4sHnBC5ByBtBItBFtBX","9jJqwHrDiCD4BlBoBEUmBiBHqBd6CVWpCOTa","35I20I_CrGAnBrCDzCf1B_C9DvE_BjE1C1C","hsJ68HBXuB1BMhBqDvCmBrC2B_B","vrJwkHG3BuCrBgBzBKnB","pgJ-rFTAPORgCVOV2BjBiBRetBuFEgBTUZsB3CgH","zgJpyDNN1BRvDRnDM","7oJg2KuCI-DgBiDJ4BYQDwBhB-BNuBXkBEkCgBeCuB7BoCFaLWlBe3CSN8BZUXIX","_gJ-sHUCkBdMBiBmB5B-DjBMlCqBrBR9BpBArBNrBKpCQR","l4I0xKPvBpBpB1DtB7BJtDtBFPbTNTfzD","njJ4uIejBgBVwBH","pwI29EhCKtBcpDF5BlBfDhBGVJ3BCnFxC","_hI8-HhD1BXA_Ba1CV1EGnDlB1CmBZFvEGrBF3CfnCW","zwI_3DlBCxBwB7DPZO3CU9BuBjBFXGhCmC","j2H65JtDrEN1B3BTHfXdDlBrB5BEzBvBfNPCZanCM5CHblBhBHrCjB1BahCAXJVNHpBBlEvFhH3FvJvGjBnBT_BVxDpCjDbXpDpB","h6Is9EPONaJ-BG0BVgBN0BRYHcbcKsC7BmBbgB","ngJqxHqC8C-BOGOHgBIUiBmBkCuBkC8DqBKSoBsBQkBmBsBMkCqBkCYUacQgBsE0B-BSwCsBmBuBIiBWiCVqBAmBPgEsBkDLsDgBoDRgG-D-CQaUyDVqEWNlBbjBXNLXVNFRjBCzBhB","lgJ6uH-CH-ChB-CjC6BNmBvBwBlBkD9B4ErCsBFgBZqBT2BHMPS1BuBzBWLgCJqDnBgCLuCO0CiBwCDgBPoBfSbgBFuBnB6BDmDvBMAcUyBrBaJ2CFoCN6B0BYqB2BaqBkByBEoBasCOuCgB8EAsDWqCEiDR","5_IosHAPcvBH9BehBRvCcjCH5BChBMfqB7BavDXjDMpCd_CexCAjCa9BEhCT3EKdqCxDWtDKP","7-IlgDC3CTxBWvDcb4CrBwCtCuBNMLKZIvCc1B0B7BYpC","1kIijFvBrBvCbtBlB_CrBpDRnCbzBCddvBJ_BGbSXiB","n4Im1KVzBDZKXQN","13IhgE4C0B","noF-wLtBmBxBGPMfyBbIlCCpBSXD9BO1BBxBNpDW3CBnDOvBPlBO_CBvBQVkBnCkB_BApBWVYVMVAtBahDcrC6CzCiBhBErB2BzBuBHSdQGSLGFDRQRFVMbqBrBGJGPkBvBQRSTuBhBwBhEBTItBrB1BMXSfATI_EddEfSPgB5CkB1BiBFmBZwBJCTN1BMdiBlBRRAbQVDdlBVD3BObLtCevCArBTnBb5BShBgBHerBiBPG","_0Ix-DyD4BsDkC6BI","3rIp7DhBnBX1BBpCLdvBlB1BpCdV","vwItmD-BdarBaJoBtB","htIixIUReJQboBLoCxB","n_H74EzBqBLAlBLpBlBxCQ1CnBjCD","hpIt0DHtCd7BNxB","1qIn6DiBPWdQnBOlDPnBnB1BHzBgB7GIRoBhBS9B","7pIruDSvBK7B","rpI56DdXfBZeHgBc2BmBSoBsB","roI40IY9CHlBUrCXvB","pmImzFkCPQPKnBcJiBpBeJ","rkIusFNWH4CRYBgBTeAS","t2H08JvBLjBvBnDnBbrB7BBlBNjBKbB_D5B","xlIqjKOgDMUWOKiC","riIytGtB8EbsCSmENgDCwD","hmH-iFtBDdG3DuCxCUjDJ_BI_BHVEVRrBDVQPwB3BKxBFXJlDhChBtBnChBHWEY0B2BhBcLgCRkBU4BHqB","pkIusFmBDOSgBUUyB","59H18EDVXZlElB","hhI7-EJ7BWlCfvB","_gHm3I3DgHRsBJ8BnBUpCiC7BYZG5BHhBPrBlBZL5BAxBNpBE3BNlCdvBFtBZjCDvC7B","9gI8uFuBIUOuBC2BccYmBNgCG4BTsBGqBNiBA2CYSUcMWgBJoBsBYEuBZqBEwBR-BrBuBrBwDH8BK0BA6BHUjBmB","xtHq0F9CgDpCLxBStBB1EkDxCBnDkB","95HsnFTkBRgC_CoCtBQX0B","l_H74EkBxBIpC","98H0lKPPDPM9CPPTF","l9H4_JamBmBSsDKmDNmDoB","32Hu6JYyBZoB8BmFeoBHsB2BiC","z2HuwFGVXFFHDtBIhBILoBNuBdMbaXQjBMzC","9wH6oGlDyELKtBF","50HulKCVOFyCc","9qGw6HpB-BtCsBRSXsCvBmB1BqDNIjBDTIVuB9CsD1F0HpBoCDiBZyBBiBKsBX-BEiBOQqBaMSiB6EUsB2CiDkBSOYFkBvB-CzD6BvCU1CmBhBWbchCkBhBexBG1CehEgD_CQZcjBGTW5EgDjC6CZWxBEtBUlCDZMpD4DvBmBjCyCRcBaKWaaGWGHmCduCrCgCLkCbchBgDfaZiBNSBeOuBjBcFuDkB","5xHslKvBoBXM","xyHkoFqBkCEaHsCqBmCGkB","3uHw2JiB8CG2BnByBKuBFgBpBqBPcbQJQHYG6BNU","9wH6oGSIgBgByB6CwBqBeyB0BkBUiBUIyBBWI4B2BmByB","nwHxlCWQoCEeMUqBsBsBQmCKK0BLqCwBwBM8CT6BCqBbmBC","voHg0JnCZxB3BDTOvCVvBBzBNXFfXnBpBrDALOF","3sHumHMzDMRcVIhBUZMnBWpBqBxBgE7Ccd","z-GqtIjBnC3B5BhDxEXlD5BhBpBrBXlBf3CVZ7BtBtB1CfnFB3BY3CqBlDQ_C","vrHmyFEnDgBpDjBJExCdlD","psHi1F0BEuBYwBqCaK","nsHotJ-BlBgCPYakChBMPJhBaJUZAfPZhCTNNAXWnCPZ","trH5nBkBdYhCwBrBUxBWXgENuBVqBnCBdSrB2BlCcpCSZyHzEsBhCkBdkBvBgCnBUTWlBW_BExBT9BAVwBpCcpCsB_B","zpHo0JGrBsBpB2Bd2BG","vpHisJ0BsF","__Gq9EBMPItCBpBabsBX8C","rsF4nF7BwBdkCVezBuBxDkCRcNqBjBadEzBJ7BOvEJvBR3BAZbvBTTpBNPlCNhCd1E9CvCpB5CvCzCVzBxBfT3F9BZAjDuBbAjBT","ljHxuFkBpByCnEkBlBmBnC","ziHu1GPEjBkBGMmBWWDSRCbVR","71G4lGfgCLiBB4Bb2BVQ9CiB3C6BNiBhBWnB6BJ0BVgB","9gHm3Id1BHzBGNWRSrCsBbYrC4BzBgCjD8BpCYPcDQIYc","1gHr6FwEsD","98Gn_B-BGacgBUMSAmB","v8Gl3F8D2BuBLiEBiDhBkBB","n8Gh3FmDV-BpBQvBHxD","p7GikEgGc","96G9-B0BPcKagBkBqCYSgBI6CHkDSwCTcAaQ4CgBoDmC2BQuBBsCWmBiBkBS2BFgDtB8DS","x6Gq6BmENmFrCiBFiCMgIE","z5G0rCYgBkBFuBjBwE7EkBPiCPoBZgBrBuBnDanBeZ-CzB8BhCQfI_B","prGjyEhBvEA_BRxBnB_B_B1BxBfVlBJtBDrDblDPXXNP1B7B3CtBlFZ9BF3BSlB","33G29BwB6CoB2EoCkEIkBH8CgBsCAKHA","72Gt5FuCR","32Gt8F4BiBY4BUSsDiBqBYiBxDDlDcfIVFlCRtB","x2GpxDSgD6BcSsB","twGghEhDmCrB0BPiBDmBDkD","p1G3pDuBHC3BMNeCuFxBqBCsBMkBb","l1GujBClB0BnBKlBMBcKgCfWXY5CL9CajBGVH1C","_0GnyDyCvBYBiCM","10G3mCoD9B2BI4BVcA","xzG0rGuBS4CkC8BB6BSSBCkDIe4B-BkBqCmC4BIkBoBwB","ruGp6DzBX3DNClBUR","lrGnxDLKVFtDiBnDL","ltG8lDHDHtCPjBvBfVbvBT","1xGgwCiDyC8CqBakBUEoCbWEgCmBkBuB","hqGh5ChFvC3BL","7oGipEhBuCEgDN2BtC-ExBmCNiBBwBIkBoBuDCcVgCJuCdqCHuBdcPiC","ttGy-DDqBTmBXMrBPFG","nwGghEPVFfOPgBJ","9uGuhEDaIY8BiD6BiCuBe8CW2EuDuBqCOiDOYmBS6BCaK0BqCwCgBoCgC-CD4BMaMuBoB2BwC","7qGrxDjBlBZ1BXtCBtCZlB","nuGuUOVsBhB2BtCcV2BX-ClCiEf-BAkCzBmBLkBC","ztGh4DiDBkBdqCNgD7BkCF","ztFw_BtBiDrB8BFgBPSf0DhBmCD0BTU1BUvB-CfoBzBiB5DoBpCMtBU1CUjCsBtB-B3BkGnBiChCmCRsBBuBUwDTkDByBUsEa0DEoCH6BxBsD","ttGu_D6CXqBUOAORMxBmBbYA6EmByCC4EjB4C7B6CWqBTiCI2BTQISgBWKkDIyCWYDqBb","hqGryCatBMtCTzDExCP3BApBJhBF3BrBlBJdQ7DRvBGlCrB7B","jtG9tDbnDtB5BDXiBpDK1BTzDCpDIpBsBnEkCpDkB1CBlBrB1F","zoGxyD3BSZoB","nyFupHrDStCAlBSzBM5D2BnFoEpEqF1CqE","j0FwqB5ILfL_BnB1GxCVBtBQ7BN","lqGvyCwCiBmBakCkCqD8Ce8Ba0D4BoCM-BY4BOkCYwBkB0BkBcoBS2DoB","j8FrxCVTXH3CLzDpB5BtB_BlB1B_BVL","jmGx1CTvBEpCFP3ChB","zoG3yDKSmBSOUEeP2BlCI7BxCaFiBM","9-F3lBrEZPRV1B5BlBnBDtBI","5oGv2DFoCKgB","7-F32DxBY_ByBrCO9DqB","pnG89GaHoClCcNuBCiBoByCLwCM8BUWBYVyBIgCPQKUmBSUoCDyBkBuCKYMeBKUqBYoBuBqBmDYUMBeb0BdUrBoBnB","n9FjyC7B5C3D5C_DlC","3mG3wC6BjBQVMrDiB3BiBhB","rmG69GqDOwBOuBemBGWOSsBUUyDc-Be0BIOOCoBKUkDYeU","jmG63B6BP2CQYDefOnBSVU1BgB1BqBzBkBZezBqBZ0CZqBrB","hyFt0BhCI9D-B3DiBzDWhBQnBmB5BkDXYX6B","t7FvuChCThCnBzDjD","ngG5yCyCrCwCtB","lgGk3BYgB2BYKyB0BuBKqCgBgBYIkDB8CzBaG2BmBWIuCJ","5tF10DxBGjDoBdElG1BnCrBxBVfDRI","_3Fx2EeoDAwBZ0D1BiCXsB","p6F3qET6BAyB4C8GEcHmH","n5FtrDnBRlB3BVlCH9BWnDe_BaX0BRgBT","r4FsKNMhBCZHHTajBOJiBcKY","p4F14DBcU-CI-ES4B","zpFkGxDcvCiCrFHpCoBZCCK","v3FkUkDsEkCyB","92FnuDkCRSPoBvCAvB","3uFt2BP5B9B1CDnFpB1D5D_DhBtCbhBzC9BZpCBtBUhDCxCDTVNHTU1CLnC2BrETrCEtB4BvGalBsBb","l2EqgBtBBzBM5CkDVQnK4C7IsDjCQjCL","tjFyIhBQvBmCTQlDgBzBqBbuBPyCfaRgChDyDf0BT-BZsBTiDCiBUgCR4CU4BA2C","tzFzwD6D2B0BMuDJ","nzFmxBe0BY0C4D2DeqBEuBrB8CKSuCc8CS0FCwDLuCAyDmBuBckCKcQ","jyF6qBMaFmBVqBTiD","jlF0mHZThBxCvBDjDsBnBeNkBhBHTG7BoBrBwB","9kFymHvC4BXK7BHpCQjBLpBcnBBbKpBF","vvF6IOJBLdLDPmBlBMvCUlBUPmBBmBZuEzBqDHgDkB8CQuBF8CrBoBlB2BrCoElFa_BE_B","ntFtyCcwBI0BLiDnBiDHmBgBwDE0BX2BBWMgBBaxBmD","jtF8BmBYyBDMEcqBccG2B","10EsjCPuBXkB9DkDZiBnCqE_BsBC6BFQZkBNmBfcJUCsDNsBnCuDnCoFB4BtB0CDYKmBsCoEcoCeqHNwBzBgCLeOqDd6EUsEFiBpBmCL4BHyDNkCauCDiBxB8B5B2CpBiBTiB","htFo9EFqCoBwBGiCU4B","3sFh2BoBL4C_CelCW1CWtBDvEbzCF3B","72EgxBlBG1D4CfmB3DiDhBKnDHxEoCrDqB","rrFlzBSYWKuCBKOCmBckBlDN","pxEisGhBpCLvBuBvDEpBgB1DOVkBTB5CV3CoBhBGfpBfxCNlCW5BZ_BFtElBpIrElCvC5BvB9BhD","nqFylFcAOHUvBQL0CRwBtBePmCP2DF","r7EIT2CjDmCdqBT0BfUlBEpCxBtBVxBLxBB","jpFg1FAzCa9BX3CazB","vrCs9LJhBXbXxBvB2BREbYlDkBzBJhC8BbAjCalFJhBThEHrCdtBD1BNjCSrBJVKtBFnBWzBBdQfCtCclBCXNpBB5CQvBLVXlBJXPCToBxBRdEZb9BzCNRGhCFfNvCGjBLLPAnBnBhBJXRLnCXRNJdbRHpBMXBfXbCRHLlFlBlDGhCXCaHSxCWrB4BJoBPa3BuBtBShDT","1iF6kHlB9BXRLRzCfVTJXBpBGdFZQrCKnEN1BQxC","_mFwjHSBQPuBFwBf2BD","tmFtvBiCS6BiB2BuBoDgC-BoCYOwDMSHmBlB","72Eu8GEcNMJqBPWZI5BmBrBCtBiBvBW7CiB_ByCpBC","rkFu5DwEpBmDTuHvD6CjC2DtB-B9BiCzBuCtC0BpBwBLkBY","nkFnxBkByB-BI8BuB2BM4BF","9hF66IwBzBmBRuBH","xhF6hHenEVhCEtBMpBHnBQ7BDdKVL_B","xhF6hH0C3BuCZ2BrBiDPejBQ1B","5gFmIGyBYuBsCqC2CmDsFqEmCDcKYaGiBsByB","9_E8gHgBQSqB","p_ENEwBrBsCESkBsB","n5Ei9I1BR_BnBXdLjB","99E05IEhBUXiE3B6C7B","11EowG9EF","_pEhE1FiB_F6BdDhBV","h3E4wBMmCB6CUoCwB2BMWJuCCyEL6B","92Eq8GiCPyBT-CA","lzE4eR4C3BmFLiGfuE","p2Ey6GoBnEQR8BZWjCUlBOpEPnB","3tE8b9BwBpDuBjCsBhBE","t-DyvBzDQtBD1FzBxBf3CAvDfVCnBYlBD7Be","50EmjC8BgDgB4CWSwBWUcM8DP8BAee8BY6DuBwBOcYuDSOgCBmCYmBYcgBOgBMqCAyBH6BTqCCQ","7xE2VSQiCHiBYcEuHzB","hqEnFHxBPf1E3CjBhBNb","9wExNCjBV9BH9BG9DFhCK1BNpC4BxC-CnC0CAgHhBsCnBmCEsBdkFhCkBOoBiB4H-DyC2B","rsEiYhBHrBcnBF","rvEmdkBmB0DY","xrEgSjBUtBGRMLgBAyB","juEu2FeV4BRmDvC4EpCiCVyBjBmCL-F9DoChB-DpBgBB","ppE6YQ-BBUNIfBtBa5BLjBfMlB4BnB","x8DnO3C9DT7B5DpB3C7CfjCzCxD3BtD","hqEnFAsBdkETyF3CwFCaQ0B4ByBW2C","7jEkrBjB7BnC3BtB1BZzE3CpECValBCnB","pqEhDcMyHCmEekEQgCF","5pE0XwCpDKZ","zsD6PFItBEbUVGjBsBlBUvEOVIlBexBAlBQpBY9B2BjCO7B4BhBC_Ff","v4C-2BZvB_ChD3BN3C7B1DrBhFXjCvB7BbhCRhCDtDStBB1CXZAjBZ_BnC3CjBXR1DnF_CVfTFN","pjE8pFFmCPiCbmB1BsBTsB","rlEuZWlBCPxBhDZhB","9mE8TuBxD4BnCa3BY7GwBpFmB3CsBjEIzCAxDYhC","vlEu7BiBoBU4BFqEQqC","7jEkrBPsBzBwBJSbwFQ6EoB4C","lkEwpDU4BGgC","5lDwoCXVLvBpDjDrFhD1BjEzChCZ3BrBhBnB1B5D5B1DtEvEtDPT","1jE8tDaBuCbqDW6BZYBkBImBkBkDZsBEoBMWSgB6BEmDKkBiC2DgBcaK6BDgDdiE5B","xjE-tDN8CGgBwBqDCwEHWjBuBRyC9B2CJgBI2BmCiFCkCpCsIZqBxBcJeCyBlBoBJaJ0CIwBSmB8CkCQWOuBIkDOqBUcuBgB","tjEviBYcmBiDiCkD4DgD2C-BYI","pjE8pFkDSmCe-DM","5hEgqCUqBgC4BAqB","h_D5R2BP2Cc","h-DhHkCV2C_B","15DqqBJS5BsBjBmBF4BNsB","r5DpKTrBxCxC","v8DxOoBxBgBlD2B1CkB7DUlBoBXwCdkC3BsCpB0BL","z7D1doBGuCuB8Bb","56DzRgCyB6CkBiBgBMY","trDoPjBxCTpDLfTThChBzB7BnCvBjD_DrBjFJnDRrB","n5DzJYRkCd8CjDmCDSRUrBQPgCN","tyDhXZB7BmBpDV","93DtWqBmDuCiCiC4C","_zD3WVhBD_CrBtCHvByBrL","zjDnYdCjBmBXIhFR1CUzCNzBC","9xD_WK-BsDuCQuB","nvBkqFpCFrBGjCyBjDgB7CuCjD-BVE1BFPG1BiCZGxCHxCwB9CG3BHvL7CrChBZAlBMXFvBjBnC1CnDZnCEhCJfLpCvBhCZhCzB","1wD8nFYNsC_CmCZmCpBwB_BKrB","5hD7qBrDFlBjB3D9BpBFrBMjBoB","ztDnR6CVsBB6BGaD","_sDjgB0CxBuCC0BpByFvBQPKhB","9rDtf-D4BwCsBaIuBD","lrD7eOvCFTdXBZQlBqBrBMnBJNXJCnDPJVlBzBtBBhBObULwBY0BKKSBqB","1qD1lBsBBqDb4BB8BYsBqB","l5CoFXE5CzBjBEVM_G4FnBwBnC0DxBa","xqDqQKiByBoBQWoBkD","tqDwtBLdF_DmB3He5B","7oDkfiBxDaxF","hkCkWDfXTtBNlCB5CMzD0B5DQpFRnEGpEoB1CC5BJ5Bd","9mD_R0ClBqBJ","7mD9R0Bc4GWmCRmBVcFsDOYDkDtBgCHmBVYd","5lDyoCUfaNqFA4BVUB6BgB","3_C4tC3CnBXfdhCzBd","hiDitFHtB9CpGR3C","1lD8iFXlD9BjCRfDbiB_BArDqBlDO_CAzC8B5DGnC","j5Cw3FvBL1BjBflBDjBvCMxBDtBPvCxB","rlDqtD6BS8ByBqCTmCCyCpBSTU9BD3BqH_BYBoBSekCUUahBwBfwBE","7jDi3DhBmFYmF","hkD0nELrBM7CD9B","pjDlWT6C","rgD6lEHQlC6BjBQ","5jDk3DKPBlBctC","vjDlWaAUN4BpD","5_C1cRJbCnBKdQ","njDlcNmBQyBZuCEQQM","1iDkzDrBtCrBxDHnBKjCkBhDezD","njD3QBiCII2BMyBBUpC","ljDojDQnCuB9CMzBhBnFE_DKnCW1B4ChEarCiCfcpBuB5GLxDsB1DATVlB","z6CqkDfVpEJbNpBnBdL","hjDpTKckBgBMY","vhDxoBlBoBVqBDWQ0B","1iDqzDWAkEgDmBOoDBkCUgCLuDkBSFmBhBgBE","9hDsvDeoBGYFwBRa","prC7yBCkCLmBtBeT-BnBU5BN5CtB_DVnCQjBS_BJ7CGvBQRQ","vhDpoBLtBArD","pgDvlBViBJ-BhBgDAyBS0B","pgDxlBlB7C","t2Cg-DBiBNczEyEPMrEW","9_C3lBFuCGkFFwB","p6CjsB5BmDXUvCcPYBS","t3B1pBtFSlCctBExCFhCMpCRxBdxEBpBMzDgC9BOtCDlCKzBqBTGtCBjCb","7_C5cQiBZuBCiBwBkCwD6CmBkD4B2CkBwHkCgDIeAiCUY","xxB88B9F4BzBafkBXsDVaZM1EQnBQpBDbcXKrCM7DqB5CqC_BGlCUjDGjBMxBiBjCe9BEvDhB","1_C5aiBNiBC","v_Cx7BiB0CmC4CSmBKmDgBiDB4C","v_Cx7BbM5BEC0BoBa4CK","9-CiwFJ4BOkC","7-Cn8B4CkBmCD","_2CjlCjB0B1E-DhBsBb8B","l-CllBgBc2COuGmDwCoEWU8BeiBkBgBqDCe","59Ct4BgCduCpC","7vCghFFSzB-BN8B9BmDpBoBPmBnBaG0BXE9BLRGH6BzBaHwBjBiC","r9Ct3BpC-DC0BagBsDB0BRuCJ8GS4BH0BPiCnB","plCv5BPyBfarBInEP_CWtBc5BO7GN5CR","32CusCDjBRjBxBvB9BlB","j3ChlCtBnBZpBpBP","v4C5uBfkBZyB","55C5nCYfoBvD","z5CuxFMcAkCaaESJaVa","v5C42DWqBA4CMwBWiB6BWUUsB8CI2B","72CssC2BkC2B-CQ2BNwBnC8D1CsDlBmDJ2Df0BYAQSAqDGgB","r5Cz7BoBIgCTgBA","l5Ck3FS0BsCqB2ByBWGiCJoBK","_vCthClEoIXUPkBfmBZgFlB4C","lqC0mBlBmCF4ELahDyBjBkC1BoBf4BdGlCA3BeXG","xyC5yCH2FlCuDnBmBGqB","31CljCGeSeIqCJmD2CQ-CD6BGyDsByDFUI4BwB2BgB8CyC-CmBoEmEYoBgBwCCeLwDMiBgByBKqCgB8DBmB","3zCmjEhBqDHmDJsB","_0C77BImCqC4COsB","puCr_BzGpE","txCsW_Cf","3zCkjEqBrByBjB0B1BapBUhCUjB","7lCp0CbuBRwBa8CDuBlCqDRSzBUVuBzBmBnBqB7C2B1BO","hwCqBLLbDtBV","1rCl4CzBS9D4CfgBJiB","_xCx1BFaEKeMQQKyBCyCqB2CHyCkBKMM","xuCv_BrDe","zxCo7EO4CqBiD","3wC27FKxBKNkD9B2CnBkBzB","vtCzVUqBQkCoBoCVyDmB-DCgCZuCnCgDjBkBpBY","hwCsBW4CSa8DmC","puC5kCHuBvBoC","pvC82DcpBO3CsDrEK5BwBL0BdezCXdhCRbIdoB","ltCi7DJzBhB7BTR","7iC1-BRMnBKrDXhEOjBNhBX","nuCv_ByCTmC7CsCT8BvBwClB4CvCQhBG7BIL0DB","1oCzciBjEJ7BlBhCxBTVThC5CLd","htCy6DuBNoCpBQBQIGcP4DU2BgBmBgCc2B8BmBO","3rCj4CkF0DYG","l6B04LfLVEROpBCJSjBSJODeTO1CqBRSFSlBCTOZIjCDZdtBRZA","vrCs9LBwBGI","zlC_6CxCFrBEnBWVY","xoC9czB0CJiDXsC","3nC_5BFyCRoCdwBzBO","_qCijBsBXyCLQI2BkCqDQ","9qCkHiDmB2BmCWK","zqC8iBJIAQYoCAc","hqC2nDBxBKf2C3EaT6BR4BjBuBLmCGyD-BSmBsB8EkCyDcEYH0C3BgF1B","9oCgOOsBSWkDsB","1lC5vBrBlBpBhE","_nC1THwBEawBoCMmBEyBqBwBQ0B-B4BwBESK-BiDoBuBiEegCsB","vwBrpB1BG1CqB9ByCViCTY1KNbEjEuB","hlCmUGaDanByCX0DCuBe0CHsBVU","t8ByvDFLbC3CVRtCfjBhDf_BA","_lCj0CoDb4BvCuBNWR2DvB2DO","9hCjoB_BjDX1Cf7B","1lC5vBgBLgDC2BSgC4B2CaMSUoCAgB","1lCh7CgB4EqCyDImBQgBQSmBQKOOoCBc","xlCx5BiB9CuB_BVhDiBzE","tlCkKWtBWVmBLwCF0DvCmBLcCcMmBsBSgBSgCUeWE4BNoBAoC-B8BSe0B0Be","plCgLyDmB4BC6BsB2BAkCsD","nlC2Jd-EGeiBQIUAyCHKDa","rkCoWqJPqBEgBW","vjC_d4Bb-BLuDBuBLmBlBK9B","lzB7gC_FBvCYtCGhEoBZC","liC2jEaGUQQyCKEmBGwBRgB9BWPSB-BYkFOWMmBqB6BW","z9B7dxBsChCyBTa","7hC5nBiBgCiCsBiB2FgB8B","zhCpZLCRB_Cb1CvC7DB3DrBpBFpGgBxBPhBAlBU7BgCLAsCOuBcqBsBgByBWOuDMiDWiBYiBTiCFwC6BkCDyDvBmBvBELYnC","zhCpZ4BOoBS","9wB0zCZP9CLdOjBiBzBG1C2BhBMnBiB9CWRSFYGiE","z_Bl8IClClBlEE1CFPRNDToBNML","73BuwC3CmBlCoCrC8BTgBEqB","3-BrYkBD8BzBiCImCV","18B7cgC8Ba8BgBoB8CgCM4CqBwBqCwBSUUoBQoCgBS4BEe2BgB-C2BQEWHiCOyBQc0DoC8D0EuBmCOIaAKKEsCKiB","h8B9yB2CXoBBmBIWUsBsCmByBiBY","v7BlsC8DB4DP6EO","z3Bx5CRsDnBeT6DtBwCKuBHoB","7wB2zC1BgBnCYZUlBgCfoDLMjBGTQfgCP4B","1pBm-DKlCJ1BzB7CjBdLxBNRzBL9CM1DoBfCzCbZ1BlBT","51BrGhBQTeEmBe-BDiBtBoChCkCJmB","zsBgPqBUMwBFqCReXKjCRpD5B9DxBnBD1BSzBF","p5B5iBZzCChDFb","l6BiRiBuB6BOQQ","l6BjOKRLlCgB5BwBpE","j6BxiBiBkBY8CyBoC","_4B3iCBYKY-CmCqBQ","34BwWmBfwCfclBgEtC0F5CmCPoEA2CnBuBJyCGkFJ","14ByWsB6B4BoBeqBKiBAsCMaqCsB","zuB88LXXdErBtBFjCbXbDVKZiBdO9BXVB","n3BtadmBJ2B","n1Bjd9BoBNqB","v3Bx5CwBI0BagBDqBTsBeoCRYMSa","t3B5pBmCvByCJ","r3Bta0BiBeCUHYf","72BqVK1CSpBNhBClBJpBUpD","x2BwlCmC6B-CUWQAYRiB5C0B","htBnKxCcrB8BTOTAvBRjCmB","n1BnhBeF4B7B6DzByBxBuBH","t0BjwBGnBuB9DQrDWrC4B_DoBvBI5B","r0BjwBLsCKsC","nwB4nECPONqD7BdsCjCiBZkB3BoBf6BnBa","9uB-sChBQnEQ","l0BtdwBRSdkBXsBxCArCWxEFjBlBjC","j0B-rCFOIKoDa","_zBpRwB1E","1zBouCaYImBkBIoBWKcLgB","vzBtb4Dc-BZsCHuCQwBNiCB","tzBvaiCaQaUqDqB8BgDqC4DmCUaKoByBGkBY0BSiBW","zyB5VInBFnBZlC","xUz8BbRZD1BafAnJ9CzEHlE1B7BjB_BErEuB","7yBprBmBVyCXoBD6DKmCP","tyBtjBCrE","tyBjoBL9DC3BQhBsBhB","3xBygBuGMoBgBc0BYQoBHmCrC-DtF","vxBq8B8BoDwBa","9oBg7CPUTIVBpBXXjBVrDVxBhBdzBL","rnB2pC7CCpBe_CwBNeJkDTiBEahByB","lpByjBVwCTWpBgB7BIK4BhByBA6BlBqBNcVyE","lqBhpB7BInCRjCE","pwBtsBRvDcxB","_tBsgCrB9ChB7EG5E","nwB4nEyBiBqBqBiFSuC0BaEyCH","jwBrxBoBvC2DhCsBF","lZu5EvCiBhDuCnB4B1C4B9B4CjB2CfmBjBW9FmCtBI","tuBriCIjCXtBJpIIlBoBhDH1DkBxB","9RkxLXWV0BPQvCKbKHeJI7D-BJSfaTGrBA7BP_BKrBLhBWnCYnBGRDnBWRLXOHHJEbWJmBTG","luB5sBQMKgBiCwDUwCiC6DWgDYYsBWWwCesBkDkCYqB6BgBgBsCyBgB","9tB59CPHANqBLqD4BUaK2B","hfo9EPNhCV7CLlBf7BIZRrBJVL5B1EM9BJjCGxDL1BfzB","ltB53CKCEHS3BgBR6BJoDSmCbcB8BaoE-D","nnBnNzCUlDsC","1sB2gCuBD2CiCwDOgBYqB0BuBSlBURgBhEgC","kPq9DZSXE3CJ7E3BtCQ1B9BjBJpEnClCRtBQ_BoBpCc1FoBzBS9BGxCYzBIjDN7CCnDQzBaxEoFpCY1BgB","hsBwzEgChB","lqBnpBNsBtBkB","_qBgkEUfW9E","1pBh2BMoCqBkEIqCNqCLUvBqB","tiB1_BPajCqBxByBjC-CjB-C","7pBqjCqBoCKqCc6B","rlB0_DhCRhBblBA","_kB6mBzBqD5B6CbiDAqBgBoDR2B","5oBm2BZW1BeVWlBiDJkCckDgBkCiBOiCT","3IziBzBdrF1EjDrCzBbtBPpBDvQqBZI","_nB7sB8DjBafmBnCqBlBiBP8ElBuBZenBiClE8B5BMV","rd3BIaDcZsBJCpBNNKRgDzB6CRgCNO_BeTiBfYZoB","rnB2pCuB4CkBagCBckBsBgBMUAW","9mBsxEebYlBsBZcbOZBV","hZi5EDhBlBxCBnDnBtCRpETnBApBlB1BO1CDVdvBtBbhDPlCpB","9c0bpBmCnCuBhCgElC6CPiB","_kBuBmBbkDrBUB","njB9qBImBoB2B","1iBisE2BCqBMqDX","yDhjD_BYRSPkCCsCzCH5BK5F2DzBO1DyEXE_BTxDgB7B4BfGfatBMtCmBXuBNmEhBwBV8ClByCHqBK4BfU","1hB_nBoBUOyBqBNsCN","xhBzLNSiCaiBqBIcC4CiB0Ba8B","lIomCpBhB7BuBxCOXHxBlB1CGpC1BvCPRGJMSuBRmBZQ7BQlBDhDzB3BB","9dp6BPT5B_D","nao0ClDlBlCENLBX","hgBbBgC","jFlNdARK1D8EpC6BxEkBlBSlDA3CanCGjCsBpCKhBe","9c_1CG1BxB1CRjD3B3BNdCZKTeTYH","nc41DlBuBrBcZkBWkBCsCmB6CT6BAsB","ofzJQiBDY9BiFzB8BB2DN2CPsBjEoGpC8C7B4BpBWlDGhD2BxEOjDmB_CG7CQ3Fd3BK_BctBG_DhC7CF_BhBTBtBQxBjCrCfnBtBLfH1C","9d6wDqBaOWH0CGcQQYGsBToCgBQeeM2EoD","3duPXErBqBZ2BN4BVwBKoBasB2D-CwDrFiBpFCpFRpDS3DzCrCFTA5B","xdlvCTdFnBoBjEBd","_cj2CqCiBmEagBPSVQhC","_csb8DgCqCFcGM0BSUiCQ4B6B0BoB4CSyBmBuBW6COYkBCasGoCkCE","zc2nCPMFaWgE","1UnnHnBwBpCcnCuB5BK","lc-rEiBFuCWuBGeL6ChCoG7BqGMsBKaH","3bgoCKwBSiBmBsB2BiBwBM8CJYQsB2B-CcsCHsBoB","ucmTVdjDrBhCPDJGpBVXxFvCPVNnCbhBXP3BK3H7BhEqBhDArCjBzBSTNd3BjEzD3CVvCGrBvBrBTjCCrBKnDuB","5akxEiDzB","zao0CW2BG-DnByCE-BQSsCa8BkCaiCsBoBScOsC","jasrCfmB5BSJMFgBIaUe2BUOOE0D","lanRMciBqBwBScckBKYqBgCeA4BmBqCMqEQYKyB","9ZinCoDyBY2B","lZxDC6EjB8ED0BKiFJuCS8C","hVq8BnD4BboB","rUtRzB8CbwCV-ELefwBHoB","nVm5E9DO","jY92BsBuCegDGoCRmD","tWhStB2CFY","5WozDT0BCgC","lXp4EwBKoDTmHOmDb","_W6jC2CpByCNYJqBjBhCrCpEvC","tWpSsCa","rR70CPpBnDxBbZpBxEAzBgBvCArCwB5G","zUv8BsBnBWLiFMaFkBZuC9CwBf0BJuDK","rU_QIJgCb0CrCwDR4E7BiDZkCxBiBrB0BR4BnBUBwDiBoBa4B8BYG6BFmBWuBTuCB-D5B6BJiBQ6B8BiBUwCJqBM-Bb","9SmoDHaXaLYJiDQgCaoBDYRKsBWIoBBeRoBL6BY8D","1P-kEVArC3B","5C2GlC6DpBaRW3D2GZULwCf2BH8BT6B1BgDnC8CJoCDQLI","rS27DF-BGWgCmB6BIGHEtCLrBWVuBZ","1EiiCfIhBF_C3B7CV3DtDzBd5BFjCULFJfNT3BRhBfDjBSjCd1CKVmBfENHxCUd-B3BatBaXsBpDiBtB","xJizLZH1BElBNbCXRdD7BX","tRk_DzB0EP8C9CsFlBkDIqBiDiECYdgDEgBmBa8DkB6CqB8DyCyDS4CYaSgByBeewE2CUUQwBwB-CkBiE2BsDOqC","zFxsCbnBlDrCnCZlCjCrChBbZ","jPkkDDqBfkC","3PtpFoEL","rBnkDnBJjBd7BpE7BvCZzCLXpCzBvB5BhCDZJ","pPloFGyBUkB0ByBoB2BoBW","gGopFyBAkDe4COkBL0DhCkBDkBKuB2B0BOClBcvDThHoB5CI7BH1BLRRJhFpCbVTfNLzIrDjDhC7DPxBVtD1ClDxD1H1G","jKjjB3B-DxB6B","5KmxCmC-BO2BNsB7B8BHmB","rK6xCmBhCBVVtBIxB4D9F","pJ3jDmBSoBqC","iEwvLtBDrBe7EgCtCiChBRxBAJH","1CjoBZgBpCaTQlCkD","xI3iBLUH4BE0EMuBewBO0B","nImmCKGwBDYG","kMr0E7BO9BZvBF3BWxCvBpCNXLxBpBzBbhBHjDH","xHlX-BwEO6EkBqEgDgEMoCyBgBSuB","nHurC8B4B2BiBeG","9EwlCX6CrBuCBa","1G95EjBUTwBF6Df2CLkCFuDMqEHcboBAiB6BsCgBgEUqByCuD0CwEUWeACK","vG95ERvCEtCoBfkBnBuB1CmB7CgClBuCnC8BnC","7EkiCSgBCmBLcjBmB","iD62BnB8BzBqD3DoDnB-BDiB","9E2oE4BE6BJ2BlBWXyClGWhE","5Dn3D2FI","9C_pF2DAiBQ","1CjoB6BoBmCEmCR2BAiBHwBMiBB8BR-BnBiCI-CF-FWiDDmDkB-BDyCiEWMqBC","jC7iCDsCeuBiB6CcqBwBQeYKUXmDHmDLShBYpC-CPyBJgDP4B","Ox9CgBsCF-DdGPOxBoEhDkDTqBFmBAmBUoC8CuG","9B4hFavBEnBN7BhB5BBX4BhCDlCGd0CpCkCxDK_B","9B5iCgDQoCsBqEM6BS0CE4BNkDoBgBc4DcsBU8DQeHqBjBUJ4Gb-BAoCRkBVatBQJyEB","LioEfqD","sJ_qDLnBTPXFxImB","V1kGLzCuBvEGjEJzBdZ","I57DkBUOWIeAkBX6B9B-C","T7zDAeRuCKkDR-DC6EL8EsCwC","Sx9CiDUoD6BQSEQXuBEO","8oBx3CZXxCdzChClCNtFhChBfzCPrD5BhEZrCE9BfnBJzCCvCLzEG","2Cr9HRepBoB","uF9_C1CX3BZ","qBRQPqDX4BYyCIoGuCqBciBuBasCC0BZiDD2BI0BSsBee","sBjBnB6CFqBIa2B4C","8B3pFQhDLjDZ1BtBtBV_B_BdTTNxBLxDW_B-BhDiBxDwC5BmE1DejBarCDZVf","8BsGOkCUwBMsDgBsCFmDegEFWhBiBNgBQ-LLclBoBHWKwCRiDkBwHAwB","qCsqBuBEkBY-BK0JHiCI2BgB-D2DiCmB","0ChBE5CkC5ESrCMXMFwBFAvCWrBWT4BPe_BQPgCXyCEaLSTElCxBjDJjBIL2BZ-BrD","oasyBRMtJgDjKOlDe","-Cw2BMqBoDsFUoCwDwBwBKCuBMU","sDh5BUrB8BTiBpBsC_BWL6BHOXE9D","-KtzIRG7BBbIlByBjCoBTeFY","yDhjDUZuCxEURqBVkBjB","yD1uIDsCbqCAwBOkB-B0BKQGwBL4B","wF1mDFvCnBjEDlEHlB","uE-vLsB4BYAiCoBWmBqBsBWqBYiEjC0DJoCX0BCeUoCgBoBgBa-BkCYmB","mH-sFE8CH0B","0KkqFRS5BMZaHU","4IhgCPoBSgB","mJn-BRqEmBkE","02BvuDRtBtBrBhBR_CX5BkBnBLTC1BcxBwBhBFvBXtFUlBQtEmDlCEnBazBErBiB5BHvBGfJnCD5BMZUTGTHXdhBP","0J5qDkBPejBG9DYrBwBpBOVCZVzBEnBYXaH","uKxtIexDAdLnB","0KztIV-HGoBMMyDqBuD2EOkCDkDWqCHiDGeMWoBY0B8DiF8FYwBIsBJ2H8B-CS4D","gQx8IQkBCsBLgCX0BlBoBtD2B","wLtSe-BuBqBUyB2BqCI2BSWaMEqBWSGoBDkB3BiDN8B","2L_zEQCeqBSCkCpBuEjBmE7BaF2GBcTWvB","4LwuCmC_BiCP4C5B2BHgCQ","oNiuME4BW0CS4DaWC4BQiBBmBGaiB0BKkDRkCGsG","-N7qIoBYsBK4CI","sOjtJ-BmCqBoCIoBHwB","ybi0CTQBYiBkBgCiBcaW0BDyBJUtBoBbsCRG5BHbSb4BjB0D_BmCH6BakEDoBNYzBwBLkBB8BFStBqBrCiFNgC","gPo9DgCYGSDuBQoBZkCgBgDJ-BKsCJyCI8BFuE","-PwBcT2BTyFTuCV0BE","gRm_D2CBwBbmDMWDqE7CgBHgGsC0CKuChByCrC4DlC2E7DoBXwIzC0BhB","iU0QsCL","8b0yBCShB8BLiBLyDZ-BEgCJiBPahC8B3B6C","iV2QW8BewFqDmESiBI8BD6CK4BgC0CaO","sVtgEoCxDWJoBKSDsBvBsCnBwBjCIXAjBhB5CApB0C3ICd","sWkQ6CRqDCuBZyEmBWAmC1B4BX","yxBowGXhBtBVRXX_CRdVT_BfXdZpCjB3B3BjEL5BpCzDJtBGtCHpBNPnBPVR1CnDRpBfblBJjCKRDhBlBF5B","-X8qC8BsB","uY23EmBZmCMsBqBiGsCuBeiDqB6I8EsCoCiCuB0BQgDoB8DoD8FkE0B0BkBKgC4B8B6CkDqHU8CqBkEYyBcoDyC6DuBmBO8BMSWM2BK6BuBoBQe2BeekDgBc2BsBoBeI2CE8BgCaS6BWgDSoBUsBwBKkCKY0BwBoCmD4B-BqBgB6BUuEoC","qZzrDUWW8BV4BnBgBGiBR-CaoD","4ZksCIKEwBsBiCWgCXoC","6Zv8BA4BUsB","gagsCkCTyBrBsBHiBlB2BlBqB7BgCvBeNehB","oa9nH-GU","ya6wBHkBGOsCYgB8BSGaFcbKbBxBJRnBd3CPhBUJMDEAE","0aj-ECoBGEcMiBLiBUuCCgDnBuDF","kmBk-DVyBzBaPWPgCQ2CBeJW_DyEHeHiDzB6CzBgE","qb-vBcvBmElC-BRaNyCrDmC7ByBXuG5BgCnB4BjC2BhB","ymBloBpCb1BpCPLvBLd5BtBXzBpBIjFvB9G","8b-yBwB9BMlB","ogB87DX3CXXvCzBHVGR","uciTcuBmBuBmBayBC8B4CuBe8DoB4CL4BC0CoB-BG8CsBmDuCmCqBsE-DASX0BAOkBqBG-BKeYIImBiBa","sdl5GiBvC","4dgwBFvCR9BM3E","wduyBcUYmC","2dr2GoCRuD7BqB9B","gnBsNIQBmBZwFLgEA0DJ0B1D2EVWlBITSlBsCPO","8dr2GgBiDBwDIgBOWgBWOUU8DmBiCuB6DkBuBmC4BuC4C8ByBQaGkB","men1GYL0BFkEckBBmEb8E5CeJ","gfg1BM0BEiCSiBmCU8BiB-CE","mf3J0GrDef6B7C4ClCsBPqCJqChBcxBDhB","mgBjYWmBGkB9BsFKwCLiDGoB","sf4vEoCB0DagDI4BY2BK","qhBrclBiBHSBmBMgB","ugBizB4BZoBD","ygB5YiEjBsE8BqDByEeyBX4BtBoCvC4BNuDhCmDBeR","-gBlcOJIVUzDYlBmDhDSxC","uhBj5EcnB0E_C","4hBhLsBgB-B6DEkBHkCIaoBoCiBgBhBmDDoBe2H","oiB_zDGoBmBgBIyDsC2FYuCAmBVsC6BiDQyBIqG","6rB25ETM_CGpEiB","gtBplBZe7BoBfCpBNhCY1BF","qlB25GSqBWWqCCeMmEmDwBqC4BE","86Ble1CjBtBdvBNxC1BtCf_C1BtB3BbRxEZ","2mBn9E2BOiE6B8CUOBKJ","4mBznBPxES_FQZgCjCYtB0DzD2BxC0BlBIbA3B","ooB7nFfcP4BCgCU8BFoBV4BImB","inBwiCmBhBMjBJVhBfRnD2DEoDfsFAcG8BwBcC","onBqNKb4BtByCzBoCVoBrBmClBgBHgBMiCGuBJqCacJsBMeF","-yBjsCpDjBVPnBvD5ChD_BnD","4pB9iBM1BkBzC","8qBgzGKxBUbWR-BL8BYkBJ","-qBrpFkBf0JtGgBhBsC3DchCkB1DmBxFsB_DRpFDrEIhDmB5DAfPxB","gsB6oDcuCDYXkBAaUsBWauBQsCpBsBHwBIwBgB8BgD","qsBkvB8HM","wtBywDb2BHoBAkBSgDPkD","wsBj6FCiBY4CB6BOqCzBsGbgCVaFcIiBgB2BoC8Ce8BoByBGuBFiD","4yBvYjDxB","6vB16E6BYiCO","wwBx1EPpDCpC","kwBh7EU7BsBhCejBqCxB","gxB9kIgChBsBF","ixB4hH2CeoBPWVSdGlBJhB","y2B--G_BrCnBG1BkBJ0D","q1Bs9GL3BmBrBS_BDXPVxCjCLXH9BtB7B","8yB7qHK1BWzB","21BpsCCyByBwBOqBT2B7CqF","-1B8gHsCAqCQ","o8BjqCTtDSlBsC7CUnBoBnGWxBefP5CI9BTnBvBlBhCR7DFjBXvBjCPxBBtG","y2Bq8BoBIcYgBqCuB4BeiDQS-BOeYKiBKqDSwBeiBkC6BWeGiBFqB1B-BDwB","q5Bk_G1CF","i6Cq0HZVNjB1BZdbJZHtCjBd3DxBzBH7BnBxBJpBbvCF1GtEzDPvCrBVbtBvCnBrBCdPnBP3C","kjCt0BVPLZfVR3BrBdRbP3CjBvCnB5ElBjBnCVhBZ","u3Bw7BsBnByBNqDCYFYN4BhCYNoDNkBTEVQNuCN8FzF","-gCmtKlBDzBsBjBIZFjDvB","u5Bk_GiBToBnCUVsCR-BzB2BVeAwCoB-BU-BL6DeqBJcnBChBL3BKhBgBZiDtBmBfgBlC","u6BtqCNiC","qrC8pKdrBvBrBNB5BUlBRRALQLmCdczBWRaAoBWkCAWJSxBwBfqDhBc5CG","07B0HCRiBLIZ2G9B0F5EgClCuBd","--B14GiBtBFxBGnBYpB2BjCoBnEaxBqJ_EqI1CeZ6BrD","g_BrmFSvBSVUHyCCoChB6BFMP","k_BviCeS-BC-BL0CbgIG6CL4EU0DF8BkBkCEgBPqB_B8ExB6DDyEhBiDcYCkDd","wjC_YE_BHdhE1C","s_BswDpCzG1BjCXzDGfkBXoCCUFOVApCMNqCSyBFeNwBtByCJiClB","w_B7eYTSnBAT","6_BowDmG8BuD8CckBqCiB","2gC8uBYCwBgBuBK8EJ","ghClhBOTSF2BK2CBcJiBbcLgGAuFnBaGmBWcC2BZ4CdiFnD","4iC30BVsBBakBmDG-BFqBvBsDxBuBFOUqESuB","giC77CqCxB6ErBgDEmBR","0iC21Ca-B-B4BuBa6CW2BwBYOMgBD2BMW2BKwB-BsFwDOSEmBFmBNQ","u0DlhB9DjBnD5BvCDhExBlCtBrDpBvDlCxCZ_H7EpCLfT3DJlEGZL5BzBhCb","qjCy4GGxBalBPjCKhBYRwCTiBZoCpDgBnBa_C","ujChZU0BwBiBCeLUSmBASLOfG","2kCv8H4ClBcdelCShD","gpChhG9BXbBnBI","ulCpiI0BJ-D7BkCT4EtCWD","8mCi8DNkBCgBMUaQOSKsDsBkBaqBMqCYQKSGqC","-mC7P6C-ByCsD2C8DGePgB","ysCs3DbsB_BMbM","kpC-vBYsCsBwCW4CqBiCQ0B6BwBYiBKuBJoCKQsBUsFE4BqBUIMW0DIgCoCuEyBUWQ0DiBuC","opC-vBiDAqDzB","4uCyiGrBsBxBO9BB","qqC20DuBhBkCKpBuD","uqC07C4DvBgCAUK","qvC0-DpBgCrBUNQNkBJ8BXsB","8qC1lJ4B1BwB7B","y6DyiKRNbCxBmBtDgBrCiCdIpDblEWZQ1B8BhBS_H0B7FD_C0B_CGbLtDrCnCN","guCwzDEVMJ2CAmBPQlBT5CIb0B7BcNUC","yuChFoBwB4B0B8C8B","8uCuuB0BB2BKiBWyB4BUG8BF6Bf8CEmDf0BlBaHoBC-CWmElBeCoDiB0CZsCa8CR","gyCmqBXoBzBWRSFWIsB","mvCw-DcDgCUWJoBlB","s0Cq6CBNLFhCJNGNQ","gyClG6JJyHlB8BjBgB7B","0yCs6DuBwD","kzCgKMgCkBiC","2zCR6BsBwC2CoCgByB2CSOsBIUIkBoBuBMmDyB","4zCu9DuCcUHmBfmBW","o0Cy6CIHiBCuBlB6CNeVKrBFtBMpBFxBYjBkBLyCFuBlBiCYOBUVMBmBakBb","80C5rIrB-CfmBSMoBE0BXwBNiLQ6BU8CwCmCQmBA-CPsBHQLoBMOLYjC2BT","o1CtuFiBLaC","s1CopDJUIWYWcIcRKRCXNT","w1CosKGqBOmBWe-BsBK6B8BSOwBmBIB8BGa","w-C4lCZFhBSnCkDbYjCezBB","syDuwD1BD_CtBhCrBpCNxCOlC8BdIhCxBvBFvBV5BM9BpB7BDhBZRA","67Cq6HtCqBpBBTJ","ymD0vCgBoD6ByBqBiCuB8FCWPelBuBzBoBnBiCTQVGjDDdO7COZQtB4B7CO3BYPSBe","-4C1xHMjBsD9CyBXyBLiEEyBNWP0F7GqBlDUhD","k5C09D0BWaCSLalBQHyFLyDhB","65C3tIsCvBmDUoG_BwBAmBK0FkDyB6B-BIuBsBSyB","g6Cq0HMQUsCIsDoBwBqBeuCoB-BIgEB","olDi4HjBiBNBrBbTAzBiB_BC3CuB","0gD84HzCrB9BvB","28Cm4KWFkBlBcHgEQuCBwBRgBD2CgBoBgB6Ba-CH","89CxrJkCToBX","y-CnqKCyCRwB","i-ClmKLyBwBqH","m_CtgLSmBG0B","s_Cn8FOVEzB","6xDu6BtCuB5CWzC2BpBsBrCezDwD_CiB","glDu8HBKHCnCD_B1BRhBDjB","yhD_sJgG6HMmBMqDmC6EesD0BsCuC2EiBkG","gkDmL6Ba2DKuBO4CuB4DoB8DsCgCO","ikD0nEOWeSmBkCgCoB8BqCMcOwCYuBQOkCWQSoByERiB3BW","ikD0nEGjBgBlB6BxDNhEAjCGR","wkDoyHSWgBMac","4lDo-HLrBNR","wlD-3HciBKyBJMjBIHe","q-DysHhBqBbS_BQjDKtE6BhC2BhBU_GElBKTMDwBpBwBJiB","kmDu-H8BIaiBiBW4DEqCTsCSUiB-BWYUiBqCsBgCYsCWmB8B8B4D6CqBuDiBUoDDiBQMYC8BSYTmCQ6CToBBWqBgCN-BEa-BmCQwBNsBrCgCNaBYSgBmCoBWmB","4mDsvCgC_B6CvBgBD0DI","-nDo6DkC9BoBP","ipDmtBDVS7BDrBJRxBZJVqEG0DYyDbkCBiBEgBQQUGgBFWjBwBVyBVW","mrD63DYHSTwBhDUPwCfaVMd","86D-5CZb5BD7BhBjBFROPeVUpDG7BJrCoB","6uDw-C7CjB","wuDo7E_BSTgBCqBmBgB","qtDo_E0CuBuC8CyDoCyBwCYaoDauCqBuBQwDR8BIwBYyC-BoEegBOyCkCqCuD","muD0uBAiBKSgDa4BT0BvC","oxDywDbnCH9BI3BgBxBEdrBxCDjC","mwDurL8BdmBhBuCxFhCpFTTlBLRPF7D","owD8rCQnBA9CMTaNIZFjCO5BR_BgBhCHRfbDnBSxBctBBxCKhCuBtCFvC","kxDo5KP5BkBhBWjBuBzFwDpG2C9DO3BBd","8yDxpIIewB6CKiCNcxBgBbgBZkCD4B","y0DsuBOTG7BPzCfjBxBBdT","iyDzqIGXuBvBe3CyBjDejB4CtB4FD","87Ds-HRSpBQ5BBRUxBJzDe","y4D5oI7CA_Bc","i2DyuDFmBPeXSbB","yxE7jCpHI3BH3BN1CpB_BDvCd5HQxDT","m5D3mBRsEnBJnBI3BuB","87D-vBpE3BtBH","ohEy8CbM1CQRWbqC3BmBHgBGwBDapBYLWCqDH0B_BoCJqB","k2D6uD0BW","24DqjBHiBXeFuBVa","k3D8RWa8B0EmEmE","y3DsvDqCSwBwB4BKae","y-DyMXsBdcboBvBgB7BCRMNY","44DriBiBU6EyEaOqDamEyC0ByBkEyCoBM0CHoBGmBUgCyBcM","-7DiwBkDzB2BJwBGYN","2lEq0BrDddTzBJfnBxBDlBnB","09D6mKPjDCnB","ypEgvJnCkEJsDLe5BiCrBgCnDsFvC0B","89DiOkE_BwCOUJWZ","89DwbiBkCyBwEO6DHyCE0BOmBsBmBB0B","-9D2yDuCkDmEkCiCyCeMsBC6BgBsBKsDBsEW8CiBgBEwGzBoCA0GYiBDkFsB8JhBoCA4M8C0CiBiELjDjC_BjClB5B1BjBpB_CXPxCZ","i-D2sH0Cc4EKgGeuEoB","6rE00CtBiBrB6C1B6BpBSxDa1BmB","yiEkuBsC_CYT0CVyB7BwBV2B9BW5BOvEqB_BIbQnGqBZyBrByBDYbwBXSlBuBnBSxBahBiBT6BC","4iEiuBOemBmBI6CKmB","qqF07B7CShFblDKbJ7BzBxBP7FdjCEzDc7BA3CjB_E5D","6pE-EXGhBWbA","-zE5GrCgEPQhBMBkB5BsBpDwD","0sEj4DCdlB9C","8mFk8BdyBtE0F5C-BjCkDhCuBlB2CTajCc3G2ExCsBvBO","wsE53DA0EeqL","mtE_nDauBmBuDgBwDOiBQ2C","kuEugEgB4CAiBPiB","6vEowHM2Ca8CqB4CK4BWSI2C-CEwC4B","owE75CWNEtB","sxE7jCuBK2BiBiIgDmGmB","qyEtEgB2Bc8Cce","06E9BnByBpCmBnBApBQ","g2ErSQ0BoBUoEZ-CE","09E8kDiCC0CayBJQVIhDUnBkBtB","--E3QoCW","0_E85EaOkBoC6C0B","qhFhQgC4BYBgCZcIsBkBcI4DP","miFy8DD3BI1BezDoBhCMvBMNSF4BJQM","-jF_1BYoBgBuC","ysFq-BxCZ7BMdBPRRnB","ipFy7BNa3BkC9BwEBgBMc4BiCMcEiBJgFOqDdgBKuBL0CNmBVUgBsCH2CMyC","itF23BtCTrCeZUFO","opGlwJRbVLvBHrBI7BoBVI3D5B7EWzFV7HqCjCE3BL","0oF1vJCpBMlBahBmBd","8pFyO8EAuFhBsCSoEVkCI","-7F8-CmCtBgB3BInBDpBPlB3BhCtCpE1B5DfrBpCpCZpCZtBzC5C9B3CvChCvBxCRPVA","ktF43BAwBWuBEaN2BbmB","41FlMpDK5CSfDfZV5B","itGmsBxDVlBC5BoClC2BzCsB7BW_EkBrDDfG_H6DrBkB","6tF_qFkFZwEQ2CesCEoDyB2BOqEI","44FtwK5DpB","uiGi_EpBDjBhBbAVSbwBTS1CHtBoBjBUFgB_BA","u6F_wK1BU","i5FttKH9C","-4FluKWwC8BiDmBWqFiCmBYmCkCqBqCkEuEakCI-Ea8B","ogGs1D5BLZPRdRjDb3CHnDf3CHxCElDc9BkBf","s_F45CmBDiBwB0BUgCBkDjBkCeuBJ","-gGwN4EpB","uoGk9ELMdKzCXTCjB0BTK","8lG9nFwDwBqFiB2BWmEa6D-BcW4BkD","moG-rBBXSxBAX7B_C","ooG2McbwCD","-oGxwJyB-B8BCsDvBmB3BiCrBiClCuE5CYdU3B","kqGmzHQjBaxDD1CNfZVnBnCbPZ9CEdQZgCxBStC","sqGw_GoBawBoCyBmBAsBwBM","4sGyTI5CdZNbTnD","8wG6xGzEkEZC","gtGihEgBSmCuCQcKsBSQiBC0DdcAaMYUUcgBmCiCiHmC0CiBU","itGosBiCeYEaRuBpCgBVwCRgEFKFATN3B","iuGnrL2BB","qwGitBoD2BwBoBmB-BUkC","kxGx0JF1DKpC0ClHsBzG2CtGG_B","8yGs8FiBAgBM","g4G-kDd7BTnEEZuB_CApC","29GqkGX0C7CkCboB","k9Gh0FuB8BsBYmFuE-C6DSiB","gwI2qHXK3BkChCuBXgBXDvBpBVHlEmDZkBXoDbgBfOpES9D2ChB6BVCLMpC4EP6BQoBxBwEVgBpEuBfYRmBC6BXeREvBH_BiClCGpByBtBFlB4BXGlCb","y_Gq0EqB4BwBBQIMqBewBW2BiCkBeoCoDmCuBwBOciBkFuB4C","khHl8E2BKwFGqEU2DoC","whHqyGY5BIlEqDaYA2BXmC9B","whHz6D8BFsDiBiFV6DvBsBdkFtGgBVmBD","ikH-8FMkBAkCIkBuCuE0BwBUgC","0mHr9JgDhDiBRkBD","woHtoFUiC6C0FkBeoBSgD8CkB8B","mqHwqGqBCyBQwEwCkBqCyBgBUWWoCckBuDawEwDcAmBbYFwBSUWgB0BcwDOO4BQWkB","msHi7I0BAuBS","ktHs0HqBqBwCuBOWSGoBmC","2tHklF2BG4BL","yvH6qFoDgCMcKmCQU","-vHu_FgB8FC8BF8BbyD","kyHn1CW1BiN_OqD7FmB3D6BnCmCzDkCrB8B7BgC_DmCxDUNsCTWNQZkBjDgBjB0BNgIhFeZKPJ7BIfYboFhEmBpBYrBGvCKVqFvCmBjCURsDnB0CzB2DhD6FlDuBzB","8yH65HuC0BwBE","y1HunJEaHsBKcWWoDmC","86Hq4HlBnCrBtBLjB","m9H0iCAcMWkBgBoBSgCC-CwBgBC","0jI2wJLcJiCPY","ikIzoK6BiBqCwC4BqB2BQ6CEuBS","ioI6oC1BrBVA","gpI4jHZjD","ypI-1FcBWJmCvCKB","sqI0vHLUCakB6CX6DOmDkBqDyBYSaAQNmB","osIu6FVpF","4rI-kII6BkB6CCyB","otIotKBZcXiBnCUN4BPYRUnCgBrBahDQhB8DtEsDvCWtB","stI-qIYekDuBkBoBoCaCSnBqBGsCSgB6CkCiB0BIcAeJiBTcVS5BIrDNvCe","wtI06CgBRkBAqBiBYoB","mvIgrHCXIJ4BViBD2BbsBB-BY-BlBuBL2EIQNc9BgBfyBX2BOqBNqE3D8BR-B1C","svIuqH6BeYaWqBIiCiCoD4E-BwBqB","ujJl8JX5BLhC7BvCV7BhC5BhBBrCStDRvEqBtCuC","gwI6_I4EAsCUyELYWmBkCUE4BTYKGgBZ0BAkBOOoBSewB2CFkDlBqFqC4CKMUIwCzBgC1BoE","q4ImqFPcHkCTiBrC4B5CUHEEI","2xImpHNRc3DiBnCwB5B","y7JksFkC4B0BmCMuBFWRUrCmBnCyC5BkB_HmBrDqBpCStDAjFxB3BB1BGxBJXPzBzB9ChCzBVxEnB","8zI8uIuBJqBE","o5Iy8G9BpBPTF_C","43Ij0J3CRdIjBVVrBD5CEX6BhCgCvBUjBoCT0BuBuEuGQuBbmB","4-I_0J_CiBxDG","w9I-kFBeTgBpBmBnDmC","gqJoxJxBMdwB1DgBpC8BtCIbiBfW","iiJ0wD-FoD6FmBYM-BgCaO2BKoFL4BQ","2zJqwJnBExBLnBThEEXMVqB","0uJ8xJXRfMRZLDzBM","ouJ88GwBRkDvCuCf2C7B8BXqFdwCDYGsBoB","6-J22DgCf4CP8EFyDf","4jKy2GiBagCGYIoC-BwBMkBP2B7BYJwCHgChBiBJ","4uKo_F7BhBxBCvBRvBAjBjB","6rK8zD4RrD-Da8CoBwCTmBC4C2BuBGqBLYZFd1B1B","o0KsyEiDpB6CO6BLyBIsBLyCCkDfgBKYa","kqNqnGnDcpCFlDZ1Ca3GyBXHlE1CzBAtBRdAzBlCrBTvBO5BiCxCgBXB5BffChB8BVSbAnCV3CEvCzBhBDlCKjBDrE7B_G7B_DElBMbAtDRtCXjHZ","24KslF-BC6D1B-BH","glLi-IYSaI0BF2FhCsClCgCpBuDhBmCCiBR","0zL2zISU0CCyBoBOC","u4L21IMiBOgDQe6B2BuEsDyC4CwBW-BAsDPiBG","k4M-5GvCJ_EO9BcpC6B","ghN4nGSSCUZa9BClCuB_CkBvCWfDZiBlBOIsBYYiB8BlBuCxBORUIgBMMEwBRUEsC","2kN29IUjBgBP8BHSV-BdWE","uoN96EtBuDDYIwBP0BqB0DeoB","6pNgnGkBZgEhBwBZoBxBgE5CQFyBOuBJoBGgCnBoBO4BDOOQEyFrCeFSK","4rNgkJ4BmCgCOaHyB8B","ykOo1IjBnBLflBPHVJIFUNQHB","-hOziBA-BeoCPiCUoBOiE8BgCE4BWiBSG8CDiBS","6lOlqCbMhBmBTgEVa5BoBJQBcFyE6CuDGSGmDb0BJiCCoBY6BJ0COyBc0BV-B","yuOtoB_BMnFExBe","unOu9FwBBiE3BwBFwBQiBkBKuBgBiBIoBUQkBESSsBOOWSGgBoCWYmCkBSsBSWMiCaQ","wuOw5FhH-D","yvOo6FuBYKQeIMWeBqBOaHeW4BSYmBaIsBgCQ0BiBQK6COYXkDCSgBeQJqBCgBNoBfaIkBHqCkBOa","m-O-sG7BBNFXfnCXb6CdFZI","m-O-sGQmBFkBWQ","2mP6rGNQjBQLDPbNFXQRFLErBcxBFfG","m_O4vGQsBoBckC3BuBPMJErBKDWdWHGJFT","m_O4vGejB0ClB","2mP6rGiBpBcPcBoBWcNGbyBG0BPKEQiBcI","0oPmnI-Df","iuPynITrB","utPmmIaDFwB","kvP2_HpB2D","0yPgtIxD5DfzB","0-Pu0ImDRoBiBiCwC","-jQq0JAPMLUCYXgDd","ulQy6KaAcO6BG0BceCkBhBuEd","2xQ25KCLOHaBSL","80Q23KgBZUF","y1QqkJMCMQUJeOiBL","62Qy_HiBMUWyBOwCAmBXqCFeNmBGWkB","s3Q4nJUpBcZKZHF","u3Qs2KsBBGdQJ","03QiqKAgBaiBQwB","-4Q0kJQPuBLMPkBvCURgBtDqBnC0CzDavBsBpBqB5ByC_BWjB0BxB","y6QqxKNDHlCPd","25Q80KWVJjBGR","-6Q0xK0C5C-BI","o_QguKEjBOZMB","0nR60GTcBcVwBvBgCvBYlCFjBQReN0BDkCkB-CDiB","igR4rKqBXuCNmBb0CJ","0gRirKY1BWXUCGFsBhC","kjRqhIDIMUtBiEwCqCOYqBEsBaKkBUQMYAqBnBW","mwRqpIvCgB3BMxCsB","k_RykIpC6B1BYpBIzBFhCYjEYRiB","4vSwxJ3CxCDN9CxBShBGxBwBpBIT","izSs_JtBrBLZRtDZdJhBMvBFROnCFjB","ozSk8KKkBLQL6BGcHoBGWFeISNwBGqBJa","u1SohKrC7B","6zS8gKXvB","izSwzKNpBGZB3BYfFhCaREPONAf","qzSg8Ke_BDdS7BVTEzBLT","jmL-4JEPSNsBQGKZuBVDXlB","hlJ4tHAYLWGQiCccAgBPkBpBRbBdhBTPBXYvBKNO","jvF9uBiBUWCuDPU5BwChEKjBAjBd3BjBZ7ElBhClB5BBtBenBiCC6BP6BBqCQsBeY2BYiBqBmBF","xsF0mFQpBWNUAUoBFsCLExBPJTAb","3sE6YeUiBCgBRChBLNvBFZcLW","zsDiQAUoBcMAOlBDVrBNRa","l3CllCKuBOUUGWJQ3BDXRfVLPENUHmB","4vB9hCIW2BW2CLiCCkInBazBGpCLfhCtCVP5BJ5B3BtBJpEGLOAoCV2BA4BNarB0BN2B","q5I5rEwBa6BHwBdQxBXjBdX7BHtBKVSLiBGmBSe"],"road":["_mNmzJmBpBqBQqBHuBK","zhN0xJNXE5BTlBOhCkBhC2EnFF1BepDT1BrB_BFf","zgNqyJYduBF6DmCeFaUgCS","xgN2gIeoBAoB","vgNs5MGaYB","99MmoIuE1EuDZ","59M86ImBPmBvB8BPiB3C8BHcP","j8Mu-HwCWqEiG","3yM-sH7BWPQTFVO1BCtBsBV6BlBgB","7xMi4H_EoDxCmB","h3MiwJfnCAbiBlB-D5GHjBtBrCSjDNxBA1BrC9CVnCE5B6B_CKpBDlBjBrCDvC","ruMqzIxBe3BDjD3B","9zMi4IwE0ByBmBkDmB0BoB","llMsvImC2DGkCLqBpCmChE0Fd0C3BUzBkCpE6C","xvMiiH2BwBiBMQyBiBaUoB2CN0BS-BDoCgBYiBPuBkByB0BoBUcuBUWgB0BMAa","7uM2zIqErC2C_BiCJ","jrMkrI-CVqBE0BpBgDpByBFsBMiBkB","pqM-gJYmE0BiDI-D8B4BQkDFSPEBsBgBkD","npMs9ImDc4C-DwCS6GFkDckCkB2B0BgBN4CuBqBGuBe8B0DqDmEeI","voMutIqCkBiBiB","xtL24GjCyBlEc1CiCJW7CgBTEhBRxDWXJxBKDS7BmBrBbZITfZQJelBS","74Lo2GpD0BnC0DjCcrB6BXB3B7BhBCba","jlMwvIsCzC6E1D","_8Lk0HIkD0CkC8ByCO6Bb0EX4BvCoD1CsC","_8L86F2BbqBMkCLsBPMTkCEsBgBiBDsBxByBTcMaeImBWIQHqBSmCB4CfqDmCeRqBxBSFwBSaLGQoBA0B0BQC","j6L-4HFjDQ9DaJe9BcVkCV","tvL2pIoDnC2F9CgGzGtDb5FRvBV1CpCvCPnBK7BwCbWnD_CXL1BC","13Lw2JMrB0BxBC3BUpBqBlBiCXanBBpBdZKtBCjEQzBgBjBBdUlB8C1BSdWBKpBiBhBsBLmBf2BR","_0L0tHoCOgDiCkEDsBQES","r0LshMJ8B","5wL2qIgBdmBOJuBmBwEoDmDuBmDoDwE","9vLwpEGuBkCyB","huLu4GyB3Ba1BkCvB8BpDgDvDiBlEkBzCkChCa_B","9rLooFiBF0C1CeNwBW-BL6CEKYFsBuBRciBD6BcMmCZsCMqCPsDnC","lqLgxHAiBgBkBCgCiBoCQM2CKqBgF","_pLk4KoCauBgBYmBcqDecoBIqBPwB5C","jpL0mLCUaQUwDiB2BaKMQkDAoBLOKEY1BELgBMSJ6COyDH6DIYiBUWiBQIgCIWJeaGoBMFUUwGwCsC4B","14KoqE7BpEjClBxBKhBrBlBRrBGpBmB5BHtCiCtBG","1nLumK4BH6C5BI3B1BzD","hyK2jM7BYzBmBDQKKkBBV6DA2CTCtCsDGwBVwCxCqBxBqCzBoB1BYZNjB2CN0EboBVgCvBsBnB6CVS","9lL-6IiEuCoC6CeUoDH-BYmCHwE8B0DJcKyBwCqE2D0BuCHwBiB0BH-Ba6Cc2BsBoBkDgBcmByBeCyBgBcUEqBRwDmCkB6CoBoBWmEqBSKaeM","3lLslJ2B3B6D9B4BxBQfJtCOfiEvBiC5CkDVuCnB","n4K6tI9CoBxDC9Ba_BM5Bd","7iLgjKWRW3BqB1BuDjB","5mKsnKPSVE7DdtDAtDUnCmBzCpB5C6BbBhBdxBB1CkB","v9KkuE1CM","9_KumI0F_EmD7B","j-K0-KSjBVrB","n9Kg_GnE8IVqDKuBgC0CIoC-B6C","n6K09G6BSyCiCkCS0D8CoB6ByBgBES","n5Ks-JmD3CoDnBsBf","ruJ-1IVMXB7CnClCA7BnBrDDrC9BvCJvDjC9EPtCmB1BKxDiCjDiE5CxGZTpCH","92KixHQiE8BuI","12JkkHTO_BM5EEnGuCjBajDmBjBA1BoBZGLU9CYhBahG0C","hyK2jMoBEsCPqCW0BDcVmBDUPIbgC3ByBAMLiCNWeD2BIUP2E2BiBgCDmBKuBN-BpBiDemBFuCWoCB4BRkCnB","xxKsnFiBpCoBJKjCSbiBHsCrB4BtB4EAqBMegBe8B","zuKqnHgBWyCWS0B","hqK-tEpBfnBB","rkKi_JhCZjDBfcnBOPkB","33Jz7CxBO1BNlDBVRRlB3BTrC5BRfjDnDDtCqBzB9CnC","7oK1pDDRoBjByCtBchByBZiB_BsBSkDPcWeJ0BOiBFkBMyBBgBN","poKwuEIgCgBwBcUsDoB","pmKpjDnBZ","jnK4nKMoBcI","hnK5jDFe1BWboBDeW4BfsBGYkBkBIYZ4BH8BwBiBmEDwBauCXURc3B6BFyDhB0BhC","nmKipGTvEiB7CgChDkDxC","hmKloDQXiBH6CtC0BIqBZ2BH2BtBgCA0DjBaX","hlKwrKiBKUXChB6BLsB7B","3hK0vE5BdlBH","x9Ji7JrBJnBQnCiCFsBxBS","zjK2tIPtB1B7BL5CqBVOrCuBZuBjCMhBAnCQnB8CvBDjDkClC","jhK-7FeF4DYqFnBkCAwBSkC6BiCkB2BMwCAaIOU","57Jo8JnC6G5C6CIgC","z_JkmF-IVqCamCuCeOoDMgFL2BcmCX0BD-BgBe8B","hzJn5EvBPvBM1DzBZbnBDxDtD","h_Jw_EkCOa-BRsCQ8BC8DHuBPgB","_9JqsF2CO2BsB4B0HLiEsBkD8B6GgD4EsBKSSZoB","_9Jy7HqDqB0BuCkBiBgDYqCP0DnC6CT","39J01EROAYPccSQASYJqBfWL2BYeJqBEiBsBQMcA-BXYasBRmG","10Jk9IvDHdKVWRsDOiDpBkFzBsDFgC","j8J8pFcOiBoD","n7JtyE0CGwDlB8CI8BT8BI","n7Jt1EIaHqCXed0CtDqBvDJnBWLWmD8BuEsB4BoByBKuCsEeS","p3J9yEvBWrCH","r6J87JEnBkD1BOV","r5JqvFqBJmCxByC7CclCTrCKlBUJyCDcZJrDVnCFjF","3tJ2tHVLxBmB9BDxCUvDvBfgB","z4JriDyCZUdyDE","j4Ju2EgCgByDUkCawEvB","_3J3yDKUwBciB2B","v2J3uDZwBG0B7BkKQqBDyDYmB","73Jp7CgCEuFoByBHqBKWXmBI-BbyB9BgBBQXkBVqCViDDwBZiBEWpBoCnCKKEyB6F-C","h3JziEkBrDbrBWpBJhCjBjBT1BG7DWvB","92JxuD-BxB","92JhzEyBmBsB8BS0BiBYeE0BT-CmBwBPKoCsBUyCoC","92JhzEoCJiBbI3BHnBS_B","12JuxGoE4B0DvB-B1B","n1JxjEA0BagEJsBXoB","v1JriEkBvCSrC4B1BAZhB_BAxCiBpBuBdSfgBJiB5CclB4EtCiB5C","3mJ2pHpDV3DCjCzBtE9Bdb","l1J8kHVwE4CsCOqBmBiBMaAiBzBmEAcSe","zzJ3vDMcqFiG4DoDoI4CqBkCyBS","tkJm9IpFjDnBK5BoClBQtBH7DxB","hzJn5EcPMxB6BvBQAsCyB8BO4B6BkBI","nyJi2H8BsCwDqCYmB","lyJs0K6CuCeBoCbqDE","_wJyqGIyEVwBRiDNoGIoD","ppJsyJpDqCRuC9CKlBF","pwJiqGYcqBO6FB4CeiBawDGwDNiBN","noJigHbJXSnBGrBsBnDW","7nJwyJYqBCuCdkCAwBzDkEzD4B","1uJsvJiBawBEcckBIiBiBwDIiBd0FlBW3BmC1CoCRK1BoBxB4BZ2DpDsBN4BpC4DjB6BnB6BGgElBmB9BcV","xuJzzEkCgBqB8ByBUmBmCoBsBkDgBuC4BsBE","1pJslIFmCU8GjEoEfmD","lsJkmMiCkCGwB0CiCoBEWSgDoByCHkCbgDUeJ2B6B0BkGvDgDHoEjCkFEgGVqEIiCNqCSsCFoE","lsJkmMW9BHrBM_C","jsJk9HK4E2B6BO-B","hrJk8HuGVgCT","jpJ8gG7B0B","1qJkyHmBGiBSiBL","loJv4EO6Be8BCmBSSCmB8DoCe6BDyBmB0CgEkD4CuE6BgC","joJnkDgEBkCnDwDvC","1iJ46ElDZlClB","9nJioHMrDejCNdGpBZV","znJwkHkBOwB4BuBOWYYmDBsB","75In5ElCUvCL9G_CZGpBiB","97Iq6GdFzBuBlBCvBiBhCApBetCORO","vnJh7ECxCOV6DR-BdqBhCkBbMf-FnDoBpCaL","jnJpoEaSAmBWSJkBS8C","jnJpoE4CR6BQYDwBlBgD6B","xmJs0IuBrBYhDkBlB","nmJywHkCjB6BN","vlJqmHqG9B0BCqCwD6BmBkCqC","xjJ1gEEwCzBiCvB4EAcqBiC","tiJ6uHnCzB","vkJs9IaQgDAyE8BmCPoBIuCsBuBsC6BH0Ba","jkJuyHc_B","ljJq0HgDa4BzB","zuIk6IzCVnDe5Cb9CwBbG7E3B_CjC","7iJuyHStD","niJgvHY5BsBpB","ngJqxH_BnC","72I_xE5BAXoBnBepFavBoB","r8Is0H1B5D1CjB","_2Iq2F3BhEfTxC1C3CxBnBtB","v-IhqDJmE","l6IpiEjBoCXCtBcXwBFiDkB4BQ-DxBkDMUAkBhByBCuBW0BFqB","38IitI4CU6BAyD_B8FhCkCrBuCJuBvBBjCwC3BoB1CmBX8BH","x8IgtJkBYyCMOoCWOUsBqCOEsBuBYa4C","j8IosG6C2B-HkDyBHkCE6CzBuBFWPiBCoCjBwBUiCNgCiB","1zIhlDZsBjBBnCmBxCHZW","r6I_iDsCGiDjBSG","72I_xETyBFiCTcnBaJmBBaoBiEHwCdYJiB","jyI1lEVTZ3C9BrDLvBnC_B9B3GApC","jrI_5ElDVzBEjCiBvCUnCoBlBHpBtBTC","p4Io6FxBJ","txIu5IrE1CrCTxBtB","35Ir5EWzByCXiB5BqCjB","94I5mFiBe4BEQQsBV","v4Is8FQOK6BkB2B0EiEDiD2B8BmCgBoBBmDuBoFW6BqB","72Iw7E6BrBiBGeeFMrBKrBkBtCW","t4Iq-EF8CS6BJ4BkBqHjB0DoBuCBuFf2D","n4IyxK2BfyBF4CO8DC","93I0hK6BzFOP6BZgB5CSXYHgHQ-DfuDjCiCpCwEf","73IwnFgC6ByCyBOcNsBiD-CEOXWWiBwCUmBgBsBI2C6CsBGgBY","r3Ip3EGuBckCoCO","xpIhkE9DBzBWCQTmB1C2B3ES","72I5pFgBQoBd2ClBqBMSgB","h0IpzE5CqB","3zI7lFTHpBjD","x1IirHsCoD2DAiCqC2EoBOeB-BeKWe4CwH","n0I9jDBkFW-BwBa","n0I3jDkB5B0Cb","xhI_8ENKIgBV4DnIoCvBiBtDCtEoB","nzInqFeY8BC","1yIokJWqBA8BoBmByDOgE8BqCLmDsBkCduBF","_0Hm9LpC2BzEY1CoBvDuFvCkB7DUjBwBA2ChCWnCsBxBqC9BQ","hxIlgBUR-BKmBnB8BH6GrD6DRejB","1qIn6D1CyBnDW","zuIk6I3B3EC_B","7kIjgF1BbXzBpBlBfhCxDvB_BLdtC","jjI28IzG7B7DGfb","hsIukHGsC-B6BKgBXcrCsBzB-D","xoH4VJ9BRN5CA5BL1CnBpDM3F_BpBfpCuBxCJjEOpEqBrEB","tqI55DKABW_BG","1rIvqDkBjBIlCOR","3lItrF5DjBLKDyBNWnCG5CRvBatBqBVwBnBuBG2BkBuBDyCciCmDkECsCNuCIWgBYsBkEP6C6B0DS6BNwBf0BY4DA2BWaD6B","7lI_gFlBU1CoCFeWyBXUXCJU","_oI3xDB1C","_kI5kBjB4CvBIxBwBY0B","_mIsRQ8BkCUiBiCiC6CD8CvBqCEWgBqBuDyCmEc0C2DaG2BPiBGsBkB4B0CaSwEYmD0D6CmBuB6ByD-BsE0D4CqD","9mIjvEmC_E8ChCiBnB","hmIwhB6BjC4BZ","7iIujFM7BPVxBDrBoB","1hItkFHjD9ClDfR","5lI1rFWbkDHuFsCGoBZyCeSH-BiBaS8C","tlIgiHeIaHsDaoBuCyC-BwCyC8DuCmHsB","tnHhuBfB3CjBPlB3C9BbhBxBJpBZ3EgCvCLvDsG3DsDnD6BZiBJkB","7iIr_EjCZ","lkIw5I6C1DJ7EyB1BEtESpCFhBzCpFDrBM7B","_jIynKqBXiDNSO","1iI9jHZNDzBe1BCfgB9BUhCkBPXlBEN","xhI_8EI9BnBF","_jHwtHFsBRiB1CoBhBctB4EnD2F5CyDZGxFPzBKzBgC9ByBdK1BjBhCV3BnD","l9H55ENHJfrCRnBrB","1uHoxInCmBjDWfyCbY9DEvDiBhEmF","l-G8eZKpKlBvN9EnCA1DWnDhBnBG","vgI5uHKLsBFYPJlB3BLdSXTVUgCiC","91HwtGzGoB3DD","__H9mBsBsBiDUamBYQiDIiBkB-CIsBT-BrCkCfiCjC","__H0uGIagC4B4E6CoCiDcOS-B2BuBe4B","7_H_mB0BrB2KhD8CkBiEauBuB","3_H7sCkCsBiHoBqDL-BOqCuBNyCGmB","v_HxoCkB5BuBf","n_H74EwFZgBlB","l9H55EC-BZkDQqCN2BnBsB","x4Hj_E5BnBfA1ByBXkC","91H9pCXUlCQrCkB9BGtBnCkBrB","r9HvrCElF","jiH7vDHDJIXoCKkCHSvCqBPYPiHQiBVkBMoBLiB1BkB9DmFrE0DvCalDOhB4BbQ1BE5Cb","h6HtyHAVVXGlBiCbkBYSpBBfcJGlBSX-BlB-BHOnB","z0HhqBtBwDPKW2BvBqC","1xHkmFvC4ErBGRenBOP6BGacUCQ","rqH8uNrBoBpC0DVIPkBlF0FV4B","h0HgnKVVBb","t6GkgM9CFZR7CarB2BhFoBhDI3BlBrDEpBLpCtBN9BdxB","l0H8mBwEhC2GK6BP4BaiBiBeF8DMSNkB9B4BR6CDeN6B7BUEekBBaNO","xzHxvFhBvBBbgBhDctBiDnCmB1BC5DU3BMlDP5BcVMZFvBmBTI_BuBtBwBTCPZXBTmCrBWjB","1yH28GkFkJQ4C","n-G5lCdzBtBX7BhCXL1CDbL7B7BlBIhDiCrCGhCJfM","jyHxuHHoDoB4DFoDqBBDqBsBA2BuBgDZ8CGQWS2CSgB4CYkBemBDF0BwBWSkBFkBnCgC","1nHs0JjB0CjCsBlB-DvC8Cd2BbQrBmD","3xHqlKoBsB0BE","xrH5nBfsDIqBtByBRExBb7BG","9wHt8HkCvBERNvCjBfxCOrBsBQ6B4C-B","hiH3vD3GgBjF5CzBPff","vuGx8EnEdnC9BXHlEBrCqCpD6BvBJxBGtBlDVN5FoBXDpBjBLAnBaxBM","xoH4VpBoBR-BCmCkBqCAaRQ9CYbQjC6E","prHg1FQLIXpBhCvBbjBEPM","ruHgsH6EiBuDfmEyC6BK-GpCgCFmBxCgBL","9tH__FOkBeBsB1B6E1D6BEYQMyBMIuBX","7tH36GR2BMYmH8CsCQWmB","__G9sBhBtC5Bb3CXrBSvCGlChB9BN","htHu0FWuB2DoDsBSiBgBqFY0CWkC-BuDSmBD","3sHv_EHtCmBrD8ChCqB3CwBJWP0BlCUvB","9mH9uEHWKuCTiBjDiC_BE","jpHnpE_CpC","7rHvjC4ElCwBSoFVqBGoBNeQ","7rHzpGwBX","xrHtqG6E8BgDU0CVcQ","lgHt5CTqBpBIpBc7CxBxBWnDX","hrHosBgCxBsCXsCrD","jqHtoBMVhBA","hiFy7MxGmFpEmCjBqB_B4E_BMxBiB3BMZYXkBjC-BJcGuBlHuF3CQxB8B9CYrBsB1BczBuBzCkBxDbtDtCrBFxBnBxCfbxB_BxB9EL1CZrBhBT3BhC1BLb","7jHuoMVoBLoD7BoEEU-ByBIiB7B4GJoChCyE1BkFF0BKgCBkE","hqHhpBuBBwChBqBDyB3ByCrB8DGoC1BiDM0DdoEN2BXwGJsDkB-CK","7oHhtCiBnB6CxB6CAkB7BuBPSxBFtDI9B","3oH3uDNaxBgBZeH0CMa-BqB6BIkBiB","zqG-lB7DCxGjC3CMRtBZZtEzCzBtCdHpB_BpDxDZR9CZ","7nH1uDgB0C2CmB-B-B0BOqB-BmFgBkCiB","n4GgzBhH4DtCGrDkBtCnB","rkH19CpBGfWPL","zmH8rJW2E","1kHxqBgCgBeC6BkBKU6BGoCmB","71Gx9CxBIjCJvBgBnC0CxBY_BhB1DtD","l-G_pLVTzBFjBwBzC1BHV","njHzuFBeXa","7jHrxF8CSYyCuC6DkDiBqBiBa4BmBwFWiB","pjHyY6COiDDyG_B8IO","njHq3BM0E-BsBqBsCwBqBKWzBwD","ljHxuFb7DvBXhBpBS9BG_CgBpB-D4BcCSP","p1G3pDzBRzC7CrBbpCZhEAbb","xhHpvCK4BeuBBUjBgBxCmBNYKWE-BuBoERqBkBkC","lhHn1GIToC9BUZAbiBJaZCZwBxB2CjCCVaHgC_B0Bb","1gHr6FdxCK9BDzEQ7B6B1B-DNmB-BoCG6BeyEOoCPYKSY","z1GmqEhBkDzC-DhB-CvDwEzB2CTyC","htGu4ErCMxBkBzBL5D4B1CNlCwBtDWjBY","t_GmlC0BSkFuEiE8BmC0B","l0Gz3GzBclEgBnCoB9CHhCdhF2DJeIS2E6BiBeKmBHqCMaBqBesB","70GhlHhBTLZnBK9BtBFTShBBb_CvBrBtBT1Dd3B","xjGv_HpBTlBEtBanBFJKVV1DAZkBhCZTSFP1CZlCuBDP6BlCfbbsBfMnC0BRkBTFtBSqB6DPkBQOD4BNiBrBarCqCAS","7-Gs4GOyBoDuDM2BJ4DaqCkBoBqEqD","5-G33GwBvBuBtCsDlDyCjD2CrB","v9GzlLEhCd3BGRcHENnB3BEXyBMiBsBaVkCC","98G3lCOkBwBMQa","38GmiE4B5CsEgBgBFyBfgDM","h8Gj_B4BzEiDnByB5BiBF","v7GrmByCiBoCZ-BG4CbsDD","56G0TWKcqBOwHwBgCOgD","36GkDmBoBuBW","p6G3lGbyBUkCqC-BW2BcI","l6GpjCgCHgCjCQjBiBHgBG6BhBiCB4Cd","noG55BXyCYgEjBwC9DsEnC0B5CctB4B5D8BrB2BC6B","54G57BCgBQW","p4G9uEN1CsB5B","7wG97ChBDnBXrBSZLvBvCnBpDApC","h4G1kDW3BoB1Bc7B","93G87BE-B","lrG_xEnFB7BKfhCxBMbX_BSDX","7xE0ZjEd1GUzBN3Bf7EevFyDlCc1IqBhCJtBblBEtD8B3DmB1BkCvB2C_ByBpB8C5DiDzCsB7DSlCchC4BxBQ","x3G8qCEvDiCpD","vzGzrD9BBTalBG","j3Gk_LsC6BmB2BiBIUkBwDwDqBM-CqDmBYiDTuBgBkEIuDvBqBiB0BSwCN2FW2EAgBSqCFmFM","5zGz3B9BLtBxBER","t2G85BNqCZuBPC1BxBajBG9EoB7Ed7DsBzFDzCMd","tzG9iHLNpBOjCJYrBLV","52G99FGnBQNkExBqElC","52Gg8BiBoBgIoD4EwGyBmBkCU8BuBqCwEiBQqGkB8CgC","52GkkBSVRR","r0GnxDjCW","v2GsqG-CoB","tuG97EjBMdJlClBnC_BrBN","p2Gv_EoBtCyBnBY3B","n2GmtFP2BE4BR4CiBwCPyBO0BjByCN2CKUgCQ6BsBtBoBFiBM0BhBiB","5wGuqFhBkDhBkBRCnCvBNG","l2GzvCmCYsBgBoCByEmBgCFOJuBQ","pxG2XMkBPiDxBsChBUxByCHmB","vrG72FAeRmBvC6BxBkC1FgF","50Gn8CHiCpB0CN4BKmBqBejCkKKwBqBoB","t1GikBQqCgDwD4B8CwCkC0F0C8C-F","j1GzzDWiCqBkB","h1G7lE0CVOboBRoBwBuChBQkBkCsBoDmDc0C2C6B0CyDYGqBgD","90GhlHoCuCC2BmBacgC4BwBIad4BvC4BpCexC6DFqBWc0BWyBwBiCSQQAoBmB2BKoCmB0BKiE","rjG32HjCgCtC2BpCgB9B4B7CUCoBdsBc4BHehF8BPoBCqC","ttG14DtBLvC-BlBNpBQuBuCzBmCVMDuBPEVLNQgBuCYU","vuG3kCtBCpCVrCzB","n0Gh7BcmDFuCOkBeeFgB2BSoBiBoCeWyB6BgBwBiCOqB","nuGx6DpELvBb","_zG1qDWgBIqDoBkDYsBuBmBW4BmBqBK8C","tzG38CGvCqB9BiBvHoCzE","rvGztHlDNbV","9yGmsHuCEyElB-CBuChBsDS-EvBgBCuDyB","5yG5-DNuBsBmBEmB","xyG_iHmDvB8CDuDZoEKsCsB-E0GsBec2BqBamBmDyBScWN-BjCqD3CqCzEkDhCKpBWXelB-D","tyG5xEGQoBCAQUYE-CacWsB","hqGwhDpBtCvC9C9CvF9B7EAhBaR","7xG2_CpB_BXtCCtBoBXsDN","puG3hEpBQnBJ","1wG85EagCeAgBS","3uG5qEXsCbY","_oG7pB_CgCtCYjB0C","xpGhoEtByEdkBdS9BIVL","voGkEjBXzBpEtCtCXtCbT","luGkUvC_DoCrFL7GPf_B_BlBNNnBCnBa1BuB1BsBX","zhGghB5BTlDFzEf5DhB","hvG_2F2C4ByCD","_uGl3FcSsCI8BekELwEImC-BgB0B8BYUSgBiDoBmCqCyGBYlBoCEwCR6BCSWcEiCpBkCkBsB","3uG5qEgBGuBgC4CS","zuG3kCWK2BsDWU","xuGj5FYEebgCNcd6D7BoBfc3B","ruG3kCqBHkJ2E8DI6D8B","huGgW2BW2EuDiFf4BE6GqE","zlGxkGEkBLWnCwBboBnBiE1DkB","3tGtjGyCYiD5BwCC","t2Fh0G7EgBpCA1BrBjGL_DgBlC4EYyBR0CQ-BBe1C0E","lsGjzDRRX1E","55FgjEhE8ENmB1E2ErDoH7DgD1BOvBB","ltG8lDqIyEgDTiEgBiCAsBX8DnD0GbyDYuC6B6BY","jtG_oCWiBmBByBtBErBeValBiCA4CtBuBzBiBnD","htG2-E0Cb0BDwBXgBCkI2FScuFkBiGsCmFA","nkGnoGdQnBNtBGzBWnDoEJB","plGhrFlBJdfJGRsCKkC7CyC1B2DJ6G","vsGozFkBjCkDxDsC5DgDjBUdoBHOb-CfehBkBlEgB_BA5CctBE3F0BjDYzCvBxDFzCnBhEK5B0DjG8D3CwBjDUxCyBjDyB3E2BnCgCd","psGz4EoDnBmCF0EWmCLwCe6CJ2BmB","x9FkqDJiBZejDwBpBmBhFiI3DmE","7rGxmDuBQa8BDkB","7rGn2F0BsCMyBecYmCA6BWuB","zrGlgCgDgEQmC","rrGm6HmBc","nrGhjD2BHkDsCkFsCmFwB","96FhpE9C1CzBPpDBxCnB7DlE_BF","jrG4uGqBnB-Cb0CSmBe","hrGq6HpGvB5DvDAnBoBnCgBtFJjBtBtBJ3BMhBqBrBoGpD-CEwDlBMpBjBhC","7jGppDREVkCnB2BpBI5B6BZBRO","9pGr1FWsB0BwBgCsEM8CkByCHwBe2C4EyEuCoD0BkBiCiDqBoBGU","_iGuyFN2DrB0D5BaXaLwBA0DLUdGZyCBqCUqBEuBH8CP4B","xpGhoE2CeeN2BKQWkCKYW6BCUNoCGiCgByDvBaE","jpGj5DI0C","96FuJzBRlC3B9BdrD3ChBFpDa","roGgEK6CfkCQWuBGYUQ8C","poGtwDESeUBkBiB0BiBMUiBmBKPuB","9nG7mFwDtB4BHyB5CyBPsBKqBrBqCjB","lmGnxCX5E","7mGpzDImBJW","x6F5uD1DLvBbvFexBD","7lGhxCE6BJgBUuCOIDec4BA2CqBgCuBsB4BoD","3lGzkGWSmBFgE3BqD_E4B3BgBvC","vlGr5CYN0CtD6D9CyBpDUNmBA","jlGomBNYOkFb-CV-DYsC4BmC","tkGlkBF6BkCB","h0FosBtDsD7B6CZM_BDxBO3BkBvB2BlD0B","7jGppDKOiDqBkBkBYsBuBYeiBsBJ","zjG5_HY8BCiH","tjG89GQ1B","v9Fh-HnByBMkCRkB7B2BxCa","hjGkuGfMPmBB6CQ-BwBiCgB-E","z3F-yFvCmDfsCnBsBrBsCES0BOGuBhCkFC0E1ByEZa3CI","_iGxsBZlBUzCE1EqBjC","9nF6kGxBBTbXAf2BrBM5BqCpCiCjB8BZ4CNoElB6BzBa3DChCMxBkBxBiC5C2B","r2F10GwBlCiB1DgBZ2BAWTI5CxBhCT_BhBDxBoBvBObN3BxBxFxBhBEvCoB","9hG34CgG5D","xhGj3BG1COfDxBkB1BH1BkB9B8BlB","5gGrwC6CnDoBhBiCZUhB","7_FnlBbsB","xgGlqG6BSqBAIM","lgGjhFgB2EyBuDK8CckBBqCYmBQoCoCqC","3_Fx_BNrCe9DNxB","j_FrlBWhC","zwFjkB7CW3FrB_BQxBlBjCH","7-F1lBBvB8BjDyDtB4CzD2BdajB","t-FvpIiCPuCWciDnB6BDoB","j-FyyFUuDaiBGcgBcBS","j-FzkCoBfWzBsChBkCpC","_9F59CMhBiBZkCV","n3FmyCHmCjB-BzBsBPaT-DAiDR-BE-BZqEf-C","l4F12D1BTtBrBxBiBRc","h9FknJiCsB","v8F30EkDnBehB","t4FwjJHkBsBOFeZahD-BduB","h6Fx2CtBbVb","n7FhkBZiC","tsFrsClCP_C7BjCKrC3C9FH","txF17BrEhItDjE7BjE5B5BJjC0B7C","t3FgyCzB7EPpF5BnDtCnCGfkCtD","r7Fz2CkBxBcBWVqCvF2EvE","5tFtzCtJtCvC1BbF","v6FrgD-BsB0EOiD2B","t6F7qE8BKoBjB6BI8CVOOAmB-BIyBgBoBGmBkByBEOKUgCwB2BKoDsBmBe4BGmB9BmFKmCHiBjBiBrCE","t6FqiEQZcDORgC3DgBJO7BanB","55F-KImCc2CBwCoB6B","35F_oI4BiCeDSN","14F75BhBqBmBkC","14F0K4CwB-BN2CO8FB4CMmEsByEoD8Cc-CF","l4FvgEwBlCsBxGiBhCLdMhDPtBA1CbrBNlE3B5B","x1F78EtCA","13F3qC4EzB6BvBoCpDoCN","13F91ESZuCX","13F1zDMgEuB6D","13F74DsEjBe5BUHmBrByC_BmBIuDNkBPMX","j3FzuBmBNiBKceUG0BJ-BK","92FluDuB6DK-BuC-CBuCMKI8CYsBY8CSuE8C4E","92FwyCkIoB4CCiHtB0BBgCWaqB","z2F2yC2CqD8D6CgBiBwBiDMqCOW4BQmGjB","nzFmxBbvBEhCJnBjBjB","30F-7GehBaJkKSmBZ2C3CuEhBYG2B-B8BmBuBGiDdeISiB","v0F1qEmCFcZCb","n0FtxBWVwCJkBvB","n0F91ByDS","1yFirBNedI","h0Fn4B6DiC","vzF5kCehB6CzB","nhFl2C5CbnBxBpBJL1BbRbpCRT5BHpBhBrBFtBtBjDzB","_xF-qBoCmBuK4DiEWiDEgEXsCkB","1xF9iDsCrBqB3BcJ","1wF0B4CY","3uFt2BkB6DhBmDN8EPWdMDmF","zwFlkB0CWqD8BiBJyBOOZ-CGcJmBlBqEjC","vvF77Bd2B","xnFpoChDhBnBBrCY5BqB","juFp1BjBDXR","zvFkJI8C","jmFhuDgBgCY-FiB0BNgCxByBL6CrD4F5BgB_CO1BW","_tF78BFiCZsC","puFu7BGWkBe","3qF5yDlD7B","7tFpzCoBMoBfoBFyBGmCcgCd0BvBiBAeVeS","79EkvCNX3G_DpCvDpBtBZ9B1D9D","ltFhhBHbMV","jqFtzCjBc5CRsB2B","58EikBbyDrBkCXoCpGwHlCoDrE4E","rsFipByB5D6BDc3BsBhB2HpBiCgBqCI","znFzoCVrB9D1D","hoF7yBTLpCF","9qFwgDe0Ba2DmB6B","xqF7uDgDJuBoB","rqF7uDLjCSjFiCHWP","pqF5uD3BaXkCV0G4CdsBI-BmBgBoB0BGiDkBoCsB","3mFx3BnDa","5pFvvBsBwD2B8B","npFz1DWsCAMRC","3gFgyGC7BV3BM3BNRtCJNbvBXO7BjBrClBVHTmB_BCvBZhBjCjBxBpCGXiBfDrCetD","zlFwoGcBAHJNfHbdJTGbfT","jkFpxB7DvB","5nFuxGNjDGnBYnB2BvB","5nFupD4DIsDhCwCT8BlBmBAsD-B0EY-FkD4EqB6BwB","znFvoCoBTcagCM","j_Ej0BfbrCbtDCxBZ","j-EykNRqCN6EZiCxBgCnBWdkBxDwEXuC3BmCScE2BYcLgCOgBBqBM6BaqB","9mF3-BiGcuBJwCY","7mFtqB0B0CEyCUMQ6C","98Ev9BxC-B5BQXmCzBLxBoBvBO","pjFnoCPsB1C6C","7lFvoCuCvFoCrCsBnEApB","hgF85D_BsBPctBCVORFTsCC4B","vlFooGgCCyBpB4CV0D7BuDVkCjBeAmCakCH","5kFwxLFkCEmBOQXYDWKUuCiBK-B","3kFw_CuBP2BB0DO0DqB6FU0CbwCxBkFjB","xkF2tMSYaiEiB6CA8BLmBOmD","niFs6LBWhBmBQqBHSjCcjBsCqBsEBwBSgBAuF","xjF_nCmBdoBF","5yEs4L_BErCXzD4B3BDfVhBA7BkB3BS","hiFy7MAmBiBqDuBqBuBmD","j8EtmJVZEnBROhBZ3BKnB5B","lhFlpCaXkGhDgCToC1B4D9BSlBDxCwB7C","z6EiwGjDvB5BEvBc","x_E6FtB1B","9gFpvBkCHKPHrB","7gFppC4BeyEmBgD8BiB4BFuC","tgF00C8FsB6CEqCY4DSgBe0C0EmBiB","rqEhwChEfhEYpB9BrCd9CAzCSVLfxB9BTRR","9_EmG4BM0ImGgCwC0CqC0BQ0BoB4BWcqCDiB","9_E71CiBfejDgBfwCFuDmB8BFsE6B8BmDsBgBeuB6BqBKsB","5_E0LqBmGpBmDGiD","v_EmFYSsCFyBcmCRwCGyBR-DoCiBEuBRiBA2BoBmCOiDuB4BDyBX","99ExHT-BXmF","v-EnvJmBMEqCMEGacQE6CN0BQiB","_5E1nBvC4CdBfb","t-EvlBKnC","l-EqvC-BFuEzCkGjB4CpBgBpCuBjLanBkE9CWzB","17EzlJSKbMLWLsCXSZuCGmB","jkD6jNRCXc7CiB7BoBzHZlErCfhB1BRtBzBvD3C3B_B9CjB_B5BAlBJTRD9BGxCyBnCYzBuCzEmDfIhCsBRYpIiD","79E64IwBU2GwBiDCsCtBmBrCgCR","v9EsZ8BsELsE","h9EouGBjBeZMfIKGJsBDEbqBBoBlBME-DxB","_8E4_EkBuCPyDM2CY-B0B2BFgBzB6BOkBiBaKUV6C","p0E5gC5CDzBiBjBqBhDiB","98EsgFWRUzCanBiClBoC1DuCZ4BnCgDFuCqBiEsB","n8EztBkBGgCqBc6BwC6B","37EiqLGuEQ0BSAoBiB8B-D6CsC4Bc","11E3oBJZOjC2B3CvCMlEFjBS","76EuiBmCuC4CqF","_5Ex-BsBqB0DN","xzEogJ3BJtCjCvBX","_6D4zBjDJvChB9BB1DnBtCIpDVvC2BnBGnHzB","1yE-6IVyBlCchBc","p2Em0IqBjBaF","_wE0vGpBQrDE","30E6xBZXHlBD3BO5B2CvFuD5CmBzBM1B0BzDEXNF","7vEyYVkBjCQxBsBR-BEkC","r0EyyISgCiByB6BkByBG","jzEt-BGRrB9B","pqElwCRkEX2B9B4BzC-DxBSZY3ByC","j0E0xB6D7E6D7D-BhBgDN0BvBwGyCsBeyC2C","hiE0yCnBZ5CbrF_CpD1EhCvGjDnD","7yE00EQd2CtBMzBSBc_BiBnBiBpD0C_BS_D2BpB","prEu1LrCsB_BIjDqB","3xE5wCoByB0BqBwB-CYG4BH","rwEm7GwBLoBhBO9CJX7BPOnCDjBhB7BfT","1wEkjG4BqEsC4BQqBVqCjEsC","3wEmjGwCPmB7BI5CRXlBF","jwE5KBRcrBmClC0B3C4CH6GkC6C4B","hwEsSyBe","nvErKA6CW4DrB2G6CkG","ztEqZHmBfoBGe","ruEmwDyCaSLWtB4BEiEvBiBC","5tE2oCmIkEuGyBlCkCLgCUuCiCwCGyB","zrE-QL5F1B_C","_mE0TvDzBhBA","rrEgSkBmCBgD","zqEkfgCF","nqEvFuBAuDuDsEuD","zpE0XwCF-CbuDE","3lEqbrBB5BnB","zoEvEI7ByBtF","xoE8eOT0BPIhCeVBxB","znEsnB6B5B","3jExVGTjBTJ_ClChC","_9DhQnCkCnE4BtCM","lyDseMGnB8B5BexBwBRaKWJI7D0B9BM3DCPJDazCNnBhBPdX1BEpB","lmE4hBzCtETFQdClBmBsBoE4C","tjEkf3C0C","_lEubgCW8C8BsBIwEB0EQuCRgGM-BXyDyBkDP4Ee0C8BiDqBkBAoBRmFhB8BDuG6B","_lE4yEmBF8BOsCR-C3B-BrCwE_B","7lEmVcPmBzBoDhC2B9B2EtBiDvCgD7BwDjD","zlEy-CiChCqFjBFkDS-B","v5CsxBhBBrCclCsD_CabNxBqB3BFtCUlBA7CVhDDhBc_CRlKsC_DyCpDa","hkE8JT8CRoBEqB","hlEyuDezDTzD3DzCf3BlBXrClE2GuB6D1DqBnC2CAYP6BB4CfkDOYtBmCjB0BlCkD7BkBrBgCXuB_CSP4BNwBzBUpB","3gE2W3DrHLA","v5C6wB7BnB_BhCbJjCA3BnB7Dc9CNvCpC5CR5BxDnCxB9BD9CWlChC9Ef5EtChBBRe","r3D8jEVjBhBZ1E1BvClDpBRjCC","3jE4lD2BRmB_Be7CmBxH","vjEilC2B-E","1hEkZMmBNmBA-BduBXI","_2DblCU_BqBXgDjEsElBoD_B-B","jjEuvI2BG-CiBmB2BoCuB","_kC-tLEnBbbXkBpBOhBkB3BJZTNdfYlDOhBkBlCIhCzBxBJhBnBjDS3Be_ChBXCpBiBtBO7BiChDgB5CJjCVpDxC1CgBhEYvCiCvD0DjD4B_BOJS","3iEwJqBUyCC6I4BmDmCsCOyDwB","5gEwYC5B","3gE2W-Ea4F6BmBcuCN2BM","ngE-rCkCtD2B7Bc5CoDxDIzBZxCuChF","hgEmyEsB4D2B6C-COkEuCauCwE4J","t_D0vBkCxCuBfQK","_-DtjBGuBkB8CekBkBK","pjDijD3B7CZTvCO9C3BzCBhCpB_DC1EvChCBtDe","_9DugDqBiBmDa4BemCKyBwC8CkCgB0C","j7DlR2BoBCgBmB-BAuBQaFE","t6D9lBOhByBxBmDpByBH8C4DmEI-BO","_5DznBMUgCS","73DzK5BX","73DvK-DsB0CuBoC-B-EuCgD6CyDBgCW4BqB6BuC","r3DZmBJ0CKkCpBoE1B2BD","l3DssERRLpBHzDKhCSZ2BD0BXsBxBc5C-B3BY3BwDzB","hoD02EZTjCjEzBE3DpD3DBhCrCdA","r2D82BcJQToBvDcjBsDvBkBfSjBO5D","31Dg-EmBI0C4B8BUgBmBsCsBkBE","t1Du9EmEcmDE6BdkBDmBkBmBwD","lyDseK9BkBpC","_vD2qDF0CfqC","hxDmGuBnDoDhDmBlIuB7ER1E","3wDka-DQoGxB","3wDkaIVqDlDOdCnBWjBQzCyFdcIsDpCwDIyCpBoCYyC3BYB","rwDuxDJyB","7vD4qDkMwG","zvD68C2B7C0BXiBvB0BhByCP-EC","pvDwgC0CkDekDoE-DiDiE2CyE","puDm4Dc8BoBwB6CqCiEuCkBkB","5sDu5DgBOPa","zsDOQXwDjB","xsDyqBaR-BRiCFwBxBgCgB6DbkDvEuBTcjB0BXWhBiDvCV9BgBjBM_D","1qDktBUkBuBmBe4CQUqBOUaewCTgEmBoCkC4FWeuCsBuBwB","poDu2E6DQ6DiBEalB6CS6CjB0C7BSjDsClBClBRRX","tlD8xFrD5DR9B","xmD0WoC2E6BgCIgC","viD4fIXHpB5C9DbV","9kDmmFwBDgEU0DNyCiBsCCuBR2BlC0BK","rgD6qOXrKG5B1BrDbrDIR2CzBO_DNnClB9BJtB7BvCBVY7BblD","jkD6jNLpBpBnBVvBRhDc3ByBdSjBWNiCPsC5CkGrEmC5CuEvDiC3CKxC0BzEYXsBRWBgCgBSmDiB2BsBgBgFgDkE2BuCKcU0BJ0CuE8CwBaqByCwBqBmBsBMcgBSA","_iDpTclBwCNqCjB","57CwvFhC5BnCpD5CN","riD9coBEMM","piD-yDOpBdVafK1B-CvDqD7EiC6DC2C","vhDKKnCDjFS3ChB3CSjE","j1C8sCMS7DuDrCGzF4E","38CgnC5BN","38CgnCYJIAJgBVV","n2Cw4BlB2DF2BlC6DrCoDRiC","3rCwsBpBA7BvBlDyBlCC7BgBxBoC9EqC","_6CkjBA0BqB2CM4BPkGEsCQwBmB4BCoB","j6CtlCWdCjBWVa3EblCoCzE","v3C1RrCI","vuC8M1DdpBjDjCZ1B1BxBHNR","n5C2FEdyBnCQvBSJ-BEYhB","x4Cw1F0CXwCDgBX","h2CmLLvBbZCXjBhBAnB","r4C3qCUrCbvBAnBgCvD","h4CpOyF0FuDkES0BgCgBMYGgDe8E","p6BohCrCFrE3CnBC_CqBtBDxDnCvDZpElCzC7BjDP","p3Cj0CMAOgBqBO0CP","x2ChnCMcgBY","v2C3zCoBgBuBHyBb","p2Co4B-C9CH9BgCjE2CpE","9uC-qBGlEPVIjBhB5EbbV1Bc_BN1BnBzBB1CVZRjDlB_BVHLROvCPjB","9yCyKjCWfB","lvCg3DT4ChBsBbITwBjBWZVrBsB","r1CirEDyB8BoHVgDY4CgC2B","l1CtlC2BnBMpBRzBQpC","t0CsVaXuDdiEgB","7zCyjEqByCG6EqBwB6CuBoB6DF6BjBqD","3zCKoBb","vzC80C4CGqD-BUqDUiBDiBmBSH8B","9yC6wCEyB6B8C","1yCIkBjEyBzB","tuCv9B9BW9BE","1sC7SPU3CiBlB2BVqCJgF","1xCu7EoB7CkBd","rpCgoCRiCrB4B_BkE5CoDdiC","xwC67F4BIqCLoF5B8BhCmC3BiBpCHd","jwC0hFkCiB4BlBQAO4BaC0D4DoDiCqB2BmBG2CiC-DSSQ","3mCmiBYPMU1BuC5CarB-BtDuD","3uC-M8BaqBiDkEgE","zuC8TgBjDb_D","tuC8MFfQVuErB0BOmBa0BJ","_wB47E7BF5BiBxDHxCrBpCrC1BjBnBGhB2BzBIxDRnBlBpEdlCZ","rtC4zEmF0BuDCM9BsBfKXbpDK3BkBpB2CZWRoBjD","ptC85LNhBiBpCgCdkB5BeJgBnB2DjBgBhBeL4Bc6BPgBzB8BjBmDNmDGuClBU0BSQ0CiCeBeamCtBmBDOrB6BX-DXsBM8BBoCfchBqCgBwBHqBbmCIYHYbClBOReEYV2BIgBWeEkCRSIoBlBSD-C8B8CF2BeYgFoCW6CNkBsB","lrC7UtBgC","rsC6uB0Ce0FN2DmB","lsCqLuBa6B8B","_rCuLkBrCHlC","rrC95CVYEY","rrC8-CgBAISfgCCoCQWeI","_jC84CX9FO1DJvBjBrB3D_B3BzB","jrC0oCyCzES7BEjCiF7EMbCnCiE1D","jrCspCauB","xqCzZahBS7B","3pCslDRcUgByC3C0EtC0EF-BYQgC4B6C","9oCilF4CGgCwB4DxBgCe6FSUWGsCUsBVsB","joCw4DepBgCb","1iCpmC7BzB7B7DPN","3mC90ByCqBCSQIkBPSIgEwCwBuBmB-B","h6B_5CDZbZnDNpBElCe5DA","vlCs2DaQUqDeQmD1ByBzBiClB2B1BoBH","v-B40BFvCzF9FbrBBlBclCFfblBKnB","hlCoJiBgDbyCEoB","hlCoJ-BFoBsBoCgBIMPS","35B8xCVHGFXZChBNELf3BuBJH_BBOVLtBdGdNpDH","tkCrJhB8CSmIV8CW-BI2C","1kC14BsBJiBX","zkCz4BRKLHTuCsDAgBL","vkCv4B8BdyBI6BcaBmBvBsC7BoDXgDlC","jkC44CwDF","77BnC9B6BhC8E_DqD","viCnnIIcXIJaOgCJMVDJsBUsB","ljCz-BAZoCT","9iCzWOcAkCiB8BBuBmBYyCLyBkC2BU-B2BYLgBuBcKsBVUS-BCQQoBDqBP4CHgCtB","_zB5gCpCoB5BBpF-CrDHLd1BR","viCtkKoBJ2DB8DeKJaIQeTMDYsBaEsB","15B6kEBVrB9B7BvBlBYJuB1Da","_hCtZ4CxBmDBqBL","x-BhkCvBjC7Bf","rgC5nCxBU","xhC6kBoEgB8CD4BbsC1CyExB","jhCpgIUvDJpBGtDTTAPoBtDCvBPxBavCVtClBjB","phC-kBqF2DuCkCsBwCGmDMU4EaoCuBgBiByH8BeqBuBF4BWoBgBwCB2Ce0DvB","_gC31JByCTcB2BRckBAKQWEAU","9gChgCcbGlBqB9B","5gCzsJAMPIW8CH8B","_5BtxCwC0CyBQ2BbPsBrDkDtGuCnCB","zgCpoIYIoBViBfgB5BkCViDrCyD9D4D9B","zgCvuK6CU8BXkBWiHacWuBM4DpB","jgCpnJ0BvBelCmBTQXDhCtB3CA9D","5_BtGcXS3BejBSpC2C3B","5exhHVK1CB5CkCjDlB7DjEhEnCTfPxCRhB1CXtBhCvCSVFFVKjClBhBL3B1DxDQxCpBpCoBvClBDLN","hxBroJ5BMpDV_CUdmBbgDjDaLQ","jyBg9BrDhCrBxB5EOhCpCVhD","93BhiCtER5BjB","l-B3jC6BtD","16BzrIGcWQQsB0DAkBWH6BXesB-BnCuBDsCiBYDQjEqBEccEoBoBJUVBBUKOFcRSNCbRnBMPSvBE","l9B_1JUjBwCLuB1BX1DSVQvCoBWeF-CpC4BPkBdeDWfGvC5DvBtB1BhBhCuBZITjB5BC7C","j7BwyDXbXpC","57BxfmBUWc2BO4BqB","t7BjsCXqDIMsBQoBwBUiCJ0B","j7BhzIuC6D0BQ","j7BhzISRCZ8CfGVVZ","j7BrsCCrCuB5DA1BkBlBQ7B-BoCSwD4BsDCcjBCjBUhBkCgBiBkBQEWLgBWkBoBC2BgC","16BxrHqBtC","t6BohCmBQkBsCyBsB","_4B33IJ3CMpCTLBZ5BdKnCcP","h6BpjBOsBcG","z5Bh0C0BOkCtB-BVWVKdRtERTUd","34B3hBoByBSqC2B8C4BA","5vB93JJ0BdKzBf9BrC9BapBkBVRDrB","93B9tHWTwBJaX-D1B0BDGoDYgCOMSdWEQLyBYuBDqBYOW-BH6BjBoDV","n0B-tCxD0C","v3BupDoC8ElBgEiCUU2B","loB9qBBOpBK_HMzCK_BYjBB","3oBTlHqBtCgCTFtB1BpChB","t2B-wDTuByBCaOY4B","31BrGL_BGnDgCzF","zlB-CvCa5BoBjCT7BkCbIHShBRtC6BJJNxD7BUAgBLEf4BRLpB9CLFpBPNYxBWEqBQUFwBKSNoBMY2CoBEckBmBKgBMkEaCIS","v1Bv_JYB0BiBWEDiBlBCFU6BSSR2BMWRcBCclByBUgBVCDQQUUF","v0Bx-BqEU","tzBxaCTb3B","9zB5yKHhBSTBRhBJDVwEvD","3zB9gCShBcLEdWAkB3B8DnBYxCkC_B","vyBxiBYnB0CpB","vyB7V8BX","xvBj8K_BF","1tBs8B7DQ","vxBkzEiDG","vxBkzENgEsBwCAQ8BasCbYIaZ","vxBkzE7BrDN5BZtBaPavBaX8ChB","3wB8zBpBmESyE","vxBhkCgB4BO6BeBKNsCMoBe","jtBtmCnCqBpBKZY","vwB99B2DqBiB6CkD0CIkB","nwB36KgCpBqCJkCOkBV","hwB50IY8B8B0BaCsBfuCDoBQ2B8BuBM-BmBWJPoB7BwBXkBIiFHcpB6BGSuBSemBSwFFyBOSyBIK8CwBuCb6JY2EoB8BIsB","_vB10IFzEcxE8BxDgCzB","5vB53JGVcPYSiBHYgB8BCoBOkCvBQcuCW","5vBnjKgE8CQ8DOQkBIgBgBM6C","rvBjW2BwBmCQcFyC0BwBmCgC8B4CsD","pvBkqF9B_BPfCb4BtDTVGlCR9CA7B4BnFmBrB-Bf","_uBrsC8FyBsBBuC7BgF_C","1uBqtBmBNwCvCiBjDoB5BIrB","tuBqzEYxEanBSA","tuBqzE8BNWE","nuB8lDmHT","juBugCyBC","_tBkmEYcHU","lrBtsKMWmBCIcbWbVnBAJc5ByBWa","1tBrtKsBqBkBL","xtBpkD0BmDjBkC","3hB_zJpC6CrDgDflBjCGvEiCZYjB0CB4BsBIsC4B","ptBvmJyBwCKkB","ntBknEoBQsDiD","lrB1_BJrCGjBDRdVX_B","jtBtmCNZKnDHVQhBM7BHlBSzCB3CsBrBqBlCF5B","lbnoCzBHZW5CPlD2BjBCdS5CFbY3Df","zsBgnEBnBiCtB","zrBijCfsBOiB","hsBsgCSTQtC6BpCwCbgD7B","7rB7gD0CM","trBhjJoBVWBSQ","jay3BrDrE_BITLVxDVTvCPRfHrCNX5Bf9CXrBhB","prB02MyCkBkC6DmF8Ea8CpB0BP8BB6CsByD6D0EiBiCsCmBgBAkC-BwCYkCIsFfsBM6FuDwFuFcK","oR4pN5JlHxBXvFN_BvBvFaRK7CpB_ExBlGnDbAxCiB9BuBVAVNnB9DgB5Dd1BZPJnBzBhClDmCZHzBG3BoBfGrC6CDS","xoBp3BKrC9C_F","lrBtsK8BPaQkBAWccEkBbM1B0BxB","hqBioBONChBeE","hqBuyEsBX6BJ","7pB2lBQQ6BI6B2B","3pBh2BsCHShB","1pBmiB-B7DmCzBa_DiDhC","xoBp3BZNHOFcKiB","npBvgD2B-CF0BcgCBS","npBvgDKb2BpBmDVsBAgCwB","5oBypCeHkBQ","hgBmyCV6C1BmDpBKbmBnCsB9BA","5oBnjJemBgCDsC0BiBI2DvBiCnC6CDgCZsBtB8BH4F5CeO","5kBj3KvBXKrBjBVBfxBzB","zoB2mBqBIwBgB","zoB2mBEtBmBzBYAGbyCxC","_lBp3B7BIVH","rnBn6CMgDkBwCkBa4BKqB6CyCoCmBQ","vf24DjBGxCqB9DL","_mBolDYScgCYcwDGMgBC4DWYgCQA2BKO","_SnpKvBMLeVQDmBhEqCTyBlCOXsBTIxBObHbkBtBQDURKdJPOGcbeCUxB6B","9mBilDwGvFsErCwF3BkC5BmGxB8BhBkCW","_VlwBzErBJX3Bb1CrCvBTzDLvBX","zgBn_BB8CtByC7Bc_B0B","zlB-CSeLsBpBWEkBVWWkBAUPQc0BFqBHYxBqBmKbiCE","zlB-CAzB","nlBr2KNwBOYByBqBWA4BqBS","_dl8KAoBxByBNgBvBSbPVU3BS","lkB0jCoC1BiBAuBiB8CCaQkB2CaW","tgB0gIxCqBTyBB6B","hgB0wC7BOrBH","_iBl2JsBkCWO","5O6rJpB1B9CE3BpBtBNrHAbOtCwCtBBPR","1iBxvK8CP8BgBmBJWEkB6BmBOUckDcgDgC","rck8IfGLYQsDH6BRWtCgBJUYiDjByBDgBgBgDLkBvB6B","2DruIrBExDTjEuD7BI3CwBjFdjCF1BIvBakBmBAwBXYrBIlF7CtBATnB_BlBZxCtCZ","5buiI7Df3BnCFlB","xhBw-HyBQ8ByBiBsB","xhBzLgB5BoBVuBzB6BVeZ","rhBvuCoBlBqCb","nhBmhCuBBiBK8BzBgBNYI0BJ","hhBgcuC1DMzCaPNrBwCvC","pcjjH7C0B3BG","sGvxIdtCtB5BP7EpChGAlDJjBvDjD7DvF9C_CxCd5CvDrCV1BSVDlBVZATlBZNhDavBmCzBCvBiBlCB","xgB8sISFgBS0CN6CWaJuBE2BTUTsCAwBO","jV9zCLyCOmC7BwBvCqDxBuBNuBCgDXWfsC3CqBPqB","ngBktImBMSJuChEcR","lgBuxCwBfoCD","jgBwwCE0B","td-tCXIxByBJc","zf-4DuB1BIhBP5F","lftuHmBO8CPgBMWZGdMBYOaFmBe","_d-mCUReCgBSEa","jY72Bdd3BNzBxBvBP","5d2lEAjCf3CsD3CWnB","3d_gCiCYqBA2BasCRoDkBoBb","lbnoC5BtEN1C","ldl8Ke0B-BaqBkDsByBoCU4DuCkDa2DyCmCsDuC6COgE4BGoB4CwDMuBsBmBiDSyDsBGSaCwFOiBoGkD4BqB","tc7B4BgBgCZ","jcpCHSmBoB","hcx0JoCoC2BsD-EoB0B2B2CuBc0B","lVsiItDe5BAvBb","7bi5BY7ByBB","5bo5BqCqEO2B","rZ4xIXnBApBObXnBY1BvBzCqB_BEVdvBbVFlB","tbkoC0BqCsCyBuCE4CNuBtBOoBqBYcsBqERDoBwBRiBzB","rbtiHGxBoBXO5BiClDUrDYhBBR","rO40HlEiFpBiD7D6BzDqE","9TnqC3C6BvEG","9VqqCGiBPezD6DZqB","rZw-GfQEO","na61CQFUSOJ2BEYOyD3BoBrCLnBClC","jUylIE4CJWTK9BCFXnBA7BrB","la6O2BiB","la6OOuD","1Y1BC-DLmCb-BE0GN6B","ja0XuBiBQwB6BWSeSCsC-BeIUYUEea","7O6dC8EqBqCFU5C6DZmC5DoExC4BrCE","7P-wGXNVvDnB1BrBe_CK_B0BZA","zZ7wCuCpD","zZ2xI_D6DK0BN8BW-B0C2E-EgFoCoFlC8BNcD4BKyC","7Kw7HGiB-ByBU2B8ByCAsBjBqCpD0DvI-DtEqD7Be","xY6jCCnCdzBKT","1Y1BOfNrB","1Y8DYVqDJQVOjCmBZ","gBr7H5CvGkBrCmBZFzBRVnBJxBdb9BfJERZfV_BsBtBNlB1CfRpBpBRjB5BJ7BddNfTzD1FNpBpBH7BdXTrBpBVftB","tTxzEGTftBxCxBvBB","pYw5BejBoCjBoEAgEhBqBbaB8BpD2EvC0DvCWhBItB","_Wv4EVmBPESvE","nXvhDcEFY","nXvhDclFDlBmBpDQgBKN","9WhgDwBqEG6D","xWzgDyCYYaqBGqBHcjBcLODOQ","tNrdpDkD7CsBTUlCmG","pW86BcKcLkCM-DyCOiBqBgBUMeDqCeSeyDyB","jW74EsDjDS1BwBvB-BvBoBFgClB4B2BOcmBQgBkBUT","jW3uHSOKuBuD-B","jW3uHBnBV7BcLwBtBepCpBzCWlDJ_DS9BFVXbShBDRXRCX","tH_jBdNrBlCjDnB1DtCRrB1BhBVrBvChC","_VlwBUyB","1Vo0DyDL6DUiDkB0BDmCsC","zK07H_BKbQzBqC7CkBpDqC","nV5uCWsCAgBUmB","nVhwFqF8FUgC","nVhwFEsCzBoDRkCE0ERsFI6CqC2D","nVhwFd3GlCvCa7CuCxCkBjDK1BhBhB","nVhwFcd2KpBEZOJ2CSkDhBiDa","3R1lEE3CrCvIYzDPpBrB3B","hVpqDkCmBgDAaWSyBsB2BsBewCQ","hVjwFLSlCSlCiBToDBsC-EA2FnB","rR4sIJsCc0BCoBPUvBSOoBtBoBHYkBqCtBmBOuBwBoCG-BTyDnC2C","xQnpBNuCtBiCXyCE6CpD8EEcqB6B","5Uo5D0DDmCU","al7HxBErDlBnBuDnCQnDoCjCgBnBuEpDoEjDkF","xUj0C4B6EmD-DQwBmCMkBoCwC4BiBwBkBW","nU9gGwC1BkEN0DpB8FnB0DuB","9TnqCAiCuBuCM4BYe","pNnpCVLhBEtDXtBA","zT2pJ0BsC","tGqkIuBmCCuBhBgC1C6BJsCrBmCFeasBgCuBQ2BHqDpB8DC2FRiDfwBXOxBMvCqB_DY","_SnpKwCH-CM","nE18HD5BTXtBmBVB1BrBPjBZHtB1CDtBdH_BMdhB1BNxBrB","nQynDVaxBA","nSr-ByBxD2BnCUjDyBlCEhBPpCUnBNzCInB","7RtoEyCBaiBoCEsCmB0CjBqBpBYUsBM","jQx-BhBFTf","rRhjCDyBZqBQO","rJ3jEfFxEgB5C5B","pPvzDvBhEoC3ElBjBlBrFdlBKhC","lQw9DnB0B","rRhjCKpBMLoBRaA","9QojBQHqB_BgBM","5Q8yHWQQsBmBB","jQx-BkE_B-CKuBLqBIsBL","vKp6BJLbDNtBvCXvBxB","hQi9DoB2B","hQmf-BgB-BmCkDgBiEO","hQDI4F0B0D","nKwlCVHpBnC9CxBPd","1P-kEmB4C","3Ko5CI2DLkBfa3CMjBYAYagCFsB","rMkrDV0BBoC0BuDzBqBjBkCRsCGgC","vO20HoBBMwC","pOo9DBgBSIkCDyF8B2BmCsCmCwC6BiBF","9N5oJiEmHaQ0BVUsBoBIWWMsBVgDKauD9BwBe0BD8BmB","5NohBmBbyDOWRoBa2CGmCV","xNjpK-BwBEsBRMHe_B8C3BgEB0DmEoFkBoDSSsBIqDiDuBBkBgB8CJ2BGYUsBGSceISBUXiDE","xNjpK2BLEdOLqBKgBwBeU8CW","pNnpC4BNmCQwBZsBHqFyByCG","5Cj8CpF8DpBkCdJ5CM","_Mm3HqBSCqBkBmBJoB","6L0uCiBgBJ2BrCoChCqD9BoBpDW1BwDvGqHtCsBrCBlBSDUcgCEqBPa1BmB","rM9xCSvBoCzC","_LwgBoB5BKtC","7I1jDzBsBvCYTaCsBoBsDUwD","zL1vKiCf2B3BmCRJ3Be3BK1BTxD","vL5pFkCIoDbmDO","tL2uGF9CO9B","pL8pDRakDQwBFUlBOD6EDgDQaNGW0Db","tKgjBZ-B","jKmtGT2C","1Ky6C-BeaYmB2EQM8BGWY","yGt-BhBEnF4C1DINStBKhBatBhBZU7BH","vKp6BmBnBkD5BAxBoB5B","rKxhFkII","pKrrEUEoBqB6CK2BuB8BJuB7B","rJ3jEEKSIJRLA","kDjqFzD3BzCP9BvBnBLlC7CXN","nJxxFrBsDByCS0BOmEQ-BSYKsB4B6BCuB","H7yFBX1C1CFtBSjCJxCQpC5BWf2B1BuBV-DvBkEDqB","nJuuCexBqBnB","nI4zCwCJegBgCeOWPgCkBEUuBeI2CH","jF90DV4BKuCbuBbyCVM","d3rDZCvEvBtBQ","vHpkBmCmBmDkDsEyBoB-B","1DmiDdoEIuE7BuDMmFlB4BJyC","jF90DZzCbTRpBA_BMX","_Gn8D6BQoBJiBGSYyBKiD8D","O0sBtB8CbSB0BTqBNsCf8BLwCxBmBRkBViDIkD","7G7gDyCoByCDqByB","5Gl9EyC-BDwC","jGgnEqB6B","R_xD7BjBfhB1BX","vExgCAVRV","5E6oE8CwC","mN-1BjBgDAsDJapDO_B4BpCgBjCInBZ3BWtBAnC0B","vExgC-CRiBkBkCO-CJekBiBK","lE3lGTvBC_BiB_CgBvBoClBkCeoCdgEiB","lDlmCxB6BWsC","sBtoCLoCtBiCvC2BjBO","lC0hFDchBM","pDvnE4BpB","AkHpBL5BI","5Cj8CLmBK8BUsBI4CRsC","1Br9CjBoB","3CuuCsCW6BLoHOkDV","xCxyCuB6BA8BegCD-B2BiC","xCxyC2BJmD5C2CpB-BpC","rBjlDcPYCScEsBTgB7BP","rBnvIanFgBvCsExE0BjB2CZsEO6C2E","KniDpB3B","BjuGdZM5C","FlfNiBUqC","E8rBOckBc","aygOgEqF0C4Ec4C","oR4pNR2BlD8BfyB7E6C5CkBVkBTIjC4ChB0BLuBG2EW8B","oB5sEyDf6D1BsBlB-B_C","kInuC_C2BlDyDRE","sBtoCiB2BgBUiC0C2BkD","2D1yDhBrBT1CTH","yBylE-BMsCF0BWyBG-FX","4Bn7IkCWGU","8BqfSPyDOgBWuBL","uEl2DpBTbA","uC1zBWcY4CuBgCyEqD-BaYiB","ycxyBzCcxCDvJ5BjD_B7DMpCZ_BA","iF_hIpBgChB0C","qKntIhCsBxChClCT","4Dg7DnBRtB5BoBhCTzByBnCKnBmBpBULSGKNI9CNfQxBJR","mEnBS6BwBmCUqD","qEgrB8C7D8D5ByBpB0D1F2BtF2BhDIxBP1C","sEvsFyBjCaFuBcoBB0BhByCtC","qOx2DrCJjBQjCLhBStBJ3BK","uEl2DSuB6B4BeUqCM2B6B","8Yn8CvCIhG_B5CE9DYfLlDrC","6NqiBPVtDzBlBhBdpDlCrCGjDJd","uI5gDTLbrBNnDbhB","mG37KKuC4DgCKSJa","oGupDcpB4CfOK-D3BmCH2C5BgBCiBtBKAIYMNaI2B7B4BB","oG30EiBiCiCkH","yG2tEchC2CvBqC1C0D5BiBlB","6Ir-BnCB","2J1xCf5E7B5B","gHq8DyBfe7B-EpFoBxC4C_DyBpB2BP","iHuxFO6C8CsC","mH-wFuGpBoD7ByEN2BdkCP","oKiqFVyBrCqD","-H1tGjBlBT5Ce_BErBcVYE","4J7xCfaNaA6D","qIrsCR0CkBgGB0D","8Ir-BsBI4CHiDasBF","mJtwJOmDrBuFEcScEyBLgChB2BAeuCsFkCsBOSG8D","mJw1CU2BMyDOe2DcwDHyCnBWCkEmG","iK40FeiEIuDHsCKyBoD-CuDVeKiBgByBQQiCuB2BFyEoCoEgBSgFYwBc0DqEW0C","mQ77K7DwDpBmCXI","oK91KtBkBXwCMcgCsBMW6ByBGSDoCQyB3ByDQyCGUqBiBQwBHYMsBoCyCmBqCG2BWoBJqCS6BuBsBUuBiBc","qKxtIuBQmCmC","mSy0EZkDXWBwBLeO-BzBQ3BqBPaCiBUoBoBiBM0BjBClBiBvBEHgBRIJSKyC","2K2jGW3BgBhB","6KvrDEQ4CtBQfNTfHf7B","sLjvIeHOVFpD","oNloE5BN","oO-qMEajBqC","6NmiBoBiBSoBe-G","qRslCR0CxBSGgCpB0B","iOgjBYWoBBeQaNsCLiE7BkBQoBL","oOprDgD0CI8BYOYkBwCLKOuBU","qU_8HErBUXFtEdzBGlCfhDZ7GflC1BlBhBJ","sQwrBKqEzBkF","oPg1BwBmFTiCaWlByD3B-BrBcWIQkBcQQgB6BM","0Pt4DgCVkC5D","0R9lJHqFPsBfqBEsB","4VruJfIvBmB9BMnBe","sap5B9BgDrBOpDEnCgBfuBHyCzB8BhBuFKwBYiBD6ByB-BgBkCBkBhBuBM4C","sQszEkBsBReA0B","sQ9mEwFkBgBWWkB","-Q-8BOEMoBuCgEkBe","-Q13IqBRsBtBSBsC5BgBrBuCYQOsBESU","mRl9E6FkBwBP2BG","qR37KBKqBQoB-CgDyBIoBQQEWVWHmBVeOyCiBwBBgCSMiBf0CU","6UmkCdapCEHO","sRv8E2CLkDUuDT","sRr8E4DoGyBuBayB8D-BcqBwBmEeakBC","wRglEqFFmCNsBduBLkLSoBHmBZ","qTs_DSyE-B2CGyB3CsJRchBa","qUpgBYXC3BvDjG","4RkMA0CyBaQF","6R-DrBpBZBBPKpBLvBGvCuBjCENVpBUjBJpBVVBpBnBzBjBFJXqBlBH7Bc1BQDNXI7BetBKlBmBnBDvB","qS-tF-BuDmDwD","6Sl9HwBG","qTxpIoCUwC6BoCTiBG6CkCkCWyByC8CagGRgBXyBnCYP-CQ","2T0xDMJSG2B2C8BoBgEC","kU6-DiBsCgCwBgDyDuF8CwBM","qU_8H0B8D6CqBEekBgBkBDSdUDkBqBkCe","-X8qCpBJDTsBnEVZzCH","2Y2wBxCwCZyB","2VgsDqBGoBwBWIwDrBgCKwDmC","4VruJSMOoB2BOMgB0BmCAWqC2BYiDN8BK6CVkBImB","wfj6JRsBxCgDjBY1BkCXKtB4CzBuB","me1jEZD7ByCbT7DP","oXxkDmB4E","4X5rDB6BbiDOsC","oXxkDQlByCnB6BNeW2BAgFzC","qXqQRnBNFiBxB","wXwqF6CwC","yb84FAcnBeLcS-CN6BG-BjBsCbgBP8B","ub45F5B1CnCpCc9CXrCgBnC","4Y3-CB0BOkBuCkDiFqE4BkByEYwBW2BoCqB2DYgBqBaqCWsC6B8DgBkBB","6Yw4EqBBYvB","mZr7CHdgBjB8BP2D1BoDR2CO","2iBtyDZUrDE7C4BjByBbwC","ybm3EdgDHsEGgCa6BCoBP-ElBgE","orBg6EhC2EjDoChBuBPuBrC6BlB0B1BU7BkDnCaHqB","ibujBiEpB2CrBgBrCoCjBQhBDfoBE","kbr8BF1BOlBCrDKlBmB7BgD_CFVnBjBnBlDFrFqB1BoE1C4BJSpC","yb85FiBY4BsD8C-BiBmBqB-D4CkE2BWgBoBY-CwB-C","ybx8BFwBKU-BPYiBkDe0BmCiDgC4BDoFW","8f24F1COvBH","4bjrKiCIMmB8BcgCLShBuBPmCQUOBwBkB4BYSmBC","4bjrKRqBdMLgB8BgEwBiFC0BmC0D","gcizBAgBWX","gc92EuErF","ic72EkE7E","uc_6IGsBc4BCuBgCuCKuBemBK8ByCIkBwBUwB2BGqCZcKOiCgBiBkCgBwBLqB4B","-c18IP2B","6gBgzBjEK","2cqzBsBtC","6c5nHiBzBAnBRxBWjCEtBQZEvBYpBCrB","-c1BuDHmCkB0BL4D1ByBI4CXyBdkDlDwBVYE","-c18IadwCXqBiBqCeyC8C8CBSLA7D0BpB0BhCET","yiBhnGSlCwBpBO9BePkB5CWR2BFSN4BvDIpCedIjBnBtBLpB1BtBNvCrBRTftBF9BhBNzCvBRExBLPtBOpDX","sdzmEqB-DAwD","mkB32ClBoBHkBAiBKCFkERkCS6ChB6DIoB6BuBKYbyBbazBgBvBIvB8CDyB","izB4uDPwBlBqB5BgEjBevCY9CT9CG7DY9BiBhC6B","ue17GmBbGVL9F4BzBOdLhCM7BNhC0BnCCpCYzB6B5GiC_D0ClBSTYxDuBzBS5BC3C3BrHE5Db3DhBvCE3D8BzCcVYrCoBPIXgBFYfkBhDgChCiB5CkBRwCKgBrB0BDanBgBXuBhD","we2vE4BK0BeoD8DgD4BqDqD","0iC81C_BJZYXwB1BU_EEjClBnBnBPEPoBTO5H2BhBD1DvBjCG5BfnBJ1BMVwB","otB5hJvB9BtB7CxBlCnBtB3BlBhCzD5BlBGnBLvBiBKQLAPrB9DrCzC","wfj6JMJUIqBFcWwBMSuBkBakBTgCJsBaUN0BI","yf50HcrBC9BiBvCqBD8ChBaE","8gB_rBjByE","-kB07FVGvBZbI_BxC","8f24FiDf6ChCoDjBkBtBWlC","mgB37EWfavD","4iB4nEvBvCnBtBZRRfInDsBhD","msBtmHrFpBXG1C2BjBDVR","klB7-EtDrB","2hBngFY7CeP","-hBivDrBiCDcUiB0BqBZwByBwEO6CBsCSQ","miBkvD4C7BoCRwC7CsCf","0iBr8KccIegCWUVmBRUCWPyCmByBE2BZqCIsBmBBsBawBYmDuDS8CyC","-iBwnE4EKsBW8BJgBW","ijB5pB2ByBiBM","-jB9vDZtB","-lB9_EX1B5B_B","sjBzjFiBvB4CvB","42B1uDKjCZfdpC_DjDlCZpCEtEqBlBoBnBBtBsBjBgC","ujBkyBiFHwChCqBV","wjBmQqBcgCF","gnBsqFTKDQTDVaTuB0BkDJ4BO8BVA1Be","4jBrpDgC_D","8jB27EyDvBqBC8BbkBGEsB","mkB32CoBkCiBY2BkC","okB_iCoGN","skB62GoBlByBL4BjByBHMb","ulB3_Cf-F","2kB36GiBzBsD5C0BjFgBvB4CnC0DvBYpB","2kB40FwBjB6BuB","2kBjwDmBwCiE2CWkC0BEsCc4F-DoBGqDJ","irC43FzIoClB0B1BejBoB9BY5DiDhBG1B_B_BhBhEP5ElDjDK5BLrBY","8kB3oDmCKoDN","8kB3oDAUUYNmDSmC","glB39EqCG","0lB_hDFoC","gtB7yBTgBpC4BHyClBHhDyC","00BxjD_B8BzBRtCH5CSvBgCxCXhCpB","6wB6iBpBzFS_FPpCjFGbabwClCaPS","uzBrtHpD4BpCNtBgBhCYrD6C","gnBwiC-BoBsDKmDtCiDLe1C-BZctBkBZ","woBm_EiBhB","0vBha5C3CpB5DxBvBFZ","8pB9lKoBuBMgBoC6CoB2CyB8B4BkBaE-BPyBOgDyD","8pB9lKIoDFuBQmCPuCIeyBqBcgD","-rB8kDkBpBEjBlCBxC1DHbAV8BXA1C","kqB3CuBP","0_BzvCPPpBEjBPdK_BTdK5BZ1CSvCDvCxBhBoBjFyBZeT6BPGWsBZ4CEuBCUsCgBewBBS","2qBloFDVcJ","4qBtnBgLhGsCnDcFsBK0E1EgDvBuE_DQbM3CyChBmCxD","8qB6zGiC6B6CyBiBwBI8BmBeMuB","gtB7yBIQbkEEsBZkBCQnBgBlB8CEsBwBA","-qB_lB0ETmBY0DM6DmB8CsCmBO","srB-5ES0F","yrB8xF0B1CiBV6CRmDO8B1B0CQqBLWT","0rB8oDAjCO7B","ssBu6DDmBlCqDTkDMoBkCuBQqBb-DBmCZ8B2BkHAgDRwB","8rB7iCMsCAoBRgBYmBDoB6ByBsBPuBC","-vB7iCrDPVQ","-kCzhG3EmBnG8CpBExBsB3BCjDsBpCPdEhD4B","gsBu_EFsDMqDlB6BnCsBRyBoBoBFoBIkBsD4EmB-CuC6DgBiCMwC","64Bt4GF6BvB-CRqDlDyHZwDnDsDlCoEjBkD","msB72GoBac8ByDoCuBsCgBeImBceBoBkBMyCoDcIiCnBgBC","kuBx0JvB5C","0sB_lH8F6CqCB","6sB0jCJmBW-BAsDgBKmByCJgCQOBeWuCmC4C8Ba","mtBoiDSpBcN8DqCkDV0BK0BXgBG","-wB16BXO_CiG","u2B_xBjDTdEtE3BXC","otB5hJuDgGgBuD","qtB6jCjDC1Bc1BHBMbOlDYLUnBWmBOoBoDBmBiBQkBB6CjBWWYjB-CZaKiBL","4tB8vD8EhCuDW4EV-BlBuBH6CSqDoC","64BpsFlCsBzFU9CH","kuBx0JA8BoByDI-ByB6BiCe2D4F-BGyBR","05Br3JTeTEnCXhDyBhCE7Ca","k1BypC_BMvEA","ovBqkHKRRjBiBT","2vBlhCBZKb","6vB_4GsCRmCgBqJK","-vB7iCeSuBCYdWF","wwB1oC2BzD0BDMNmCA","-wBnlIH5B","2wBhnIBrBoBrCjBrCQjBV1BaxBmBhBG5BJdKRhBtC","-wB16BamBkCuBUC","-wB16BmCjFUxD","kzBmkFHadKTkBPKGK","20BssG_BqBtBkC","wxBxyDRrCMjC","4zBrjClBPbtB","2xBplCNTKpBIAD-B","2xBr4IsBiBiBgCJqBOYMuCCsF","8xBs-FfkFE4ByBgDwBCCwCMyB6CFSXL1CerCZjCF1C","kyBkhCYmC-BuBVgDEqBQI2ER","s6B39DPNPItCiCnBmC_CmBrBuBaT","myBm7GkBMQgB","gnC_3HBiBlBsBDcxD2DLoDlC4BzBOhBcpCarDKhBOvBNjCM","m7BtOXFnBhB3BnE7BxC7BpBnBL","0yB3lIB5BkB3CWX-BhBkCJyBjC8BbmBzBWDoBkBODejB2BZmCWOVuBFQNCrB","4yBpHPmCG4B6BSyBiBYkCmB6BqEmCuBoB","skCgvHxBQfFhCjC_CpBrGtElDjDLXArB","64BpsFPRpCfzCRPT","mzBzH8BhDmBfgDfiEhDmEJsBrD6Ba","ozB3HuCgCmGcgF1BgEFuC0B4BCwDqB","60BnjHDkBPcU0CnBqCHoD","2zBv5EkFOqFsB","8zBluHenB0InIuCpBmBlB0DpC","k0B0vBB-BxBuBAqBUMQqBgBUIUgBMkBoCyB0B6BR8BGqBSGHgB6BaMYIoCJcMBoBeawBBsBkBWFyBSeDsBe","m0Bw2C0BCWVkBEoCtBBPSR0BDWEmBuBmBKSSmCK","m0BwvB6CJ2Dd4D2B0Cf","s0BlmIkFiB-CmBiDPwBEuEgC","w0BxxDmBNqBQ2BAkBamEyH0B6B-B0EIyB","w0B_3B-BgG","i4B5gCzBuCQ4BLmBxB-BPwB","20B33BoEyC0Fa","60BnjHqDoCYc","s4B7mHxD0D","s1B1hFwDpBuCzC2CDoBb","y1BgfsCtBUvCQJoBEMPApBZjC2B5CT3FWlH","y1B5jC0C3B","y1BtsCU1C1BpDUnDhCxIoCtDMtCLzEkBnB","s2B7sCQoBkCkCIoBJM","s2B7sCHXIBwDO8ByB","u2B_xBmE8G8BoBD-BauCdgE","w2BqsGoBOiBiBwC6DyEf","22B5hFD9BONGdwD9DQlC","42B24G0CnBadS9BDzD","62ByjHkBaCU-BCiB-CyBgBqCoC","g3BtmCEYQKSF","24B7nC5BQEe","g3BtmCyBL","i3BtjDuDsCgBCkBWwBiBoB2BUG","m3B1mCmCDUbFbjCD","0-B2oBLcpCwCvDuBfiB","46BmsFvB2BrCKtBiDAoDmBsBsB6CIqEV8D","63B3yHLkEoBgEB4Bd2CKaiBYKUVkEOoDQYsCM8BuD","khCosK9BdlCOtCNjBUxBC","ojCgvFtB6CVU9CK_B8BC0BLe7DwB","s4B44CDWSgBR0BWY","w4BivKkDV","m7BnrFxBhBZA","64B6sKTgDvBiDSiBwBWemBsBe","64B68CQMCYDyCqB8C","84BtzHkD9LDtC1B5C","-4B7nCqBDOhBUR","o5B85BgEuBoDiC4CFc0CwBGoCyB4CD6BQmCb2BK","s5BqiDoBUYF","s5B3mC6LRgEZyCXeTgBAiBQ-J3B8CMYJiB4CDoDK6C","s5B4oCmCnBafMrB","u5B2oC4BqG","05Br3J4EkD","85B_pCuBM","m6B0GsBtB0CG","s-Bv0JmB7DH_CIxB-BvDlB3EVpBpBlBD7CP9BXPRnClBXQlBaPkDIcLYhBElBHVjBT7CrFjC1BVhB","u6BhlJYWboFO6ELSU-CsBqCQsD","u6BhlJsB1BmBeYsBuBWwBLcIqBoCwBYGcqBiCYFsBaciB","y8BgqF5BmC","2tC9BhE0GV4BH0BI0DPyE5BsCZiDnBiCRkEX8BnCQlBiBHmBMqClCLxCe","m7BnOwDoC6GsBgFsDuCiDCwBwBcgCGqBJ","kgCnoFlChB3C9B","m7BnrFwBnDOxCYrB","67BzpCQG2C8C","miCl3BlEdTGVJnBzBJ7CVhCIvBT1BiC3B","o8B8yCgBgBsD8B","o8BvhBEc8CyB","q8BrrCYvCgBHyBvB","s8Bh4EejBwBnDUtCsBlCGvBTXXnD","s9B4FmBwEoB-BuEcoBY2B6BmDmBeeMyDiB0BkBYwEoB","i-BpxKcc2EU0CBwB0BsBDsBK0BoBSwBSOgBCqDf","k-By2K0EU2BgCqDiBUoBwBIoDgDuEsB6E8CmCU4ECwD4B","u-BnzFoBtD2C3D2BfuB9ByBb-BzC","u-BqmBBeOWFY","8qCrlJNZvBbnCTXXExCjBhBDREjBa1BF1BbPjDGlCnCZLDV","0-B2oBQOOsBUQgBNcE-EyBeBsBOQHoBSgEN","4-Bt0GkB0BM0BmBuCkCyBU2BA-BgC0CWmDmB2CeG","8-BorHqDkD4BkBiCCuBMiDyB","8-BorHefuBK2CXMNBjBqBxCuCZmCHmBrBDlB9B9BzBdRvBdZQPPpBSCLf","--Bz4GmBuBuBHqBmBuCP4CsBuCjB0Be","8pCqkGrBK3CsBlCQZSLmBE0ChCwBlBuBDgD","0uCz_J9BehCOJOO2BjCyClDkBlDVlCKVO","w_BumCmCfoCIYPwDZ0DtC","0_BzvCkBzBcnCerB6BZ-BDaVQ1CQpBSLEtBzBXVV","0_BzvCcBkCgB4BGqCwEqCUaqB","6_BywGeK2BwBqIauBqB-Bc0BuC","giCh7C_BpC","ggCr9CMtCqB3C","miCl3BlBgB","wnCilGVhBdTN_BdAVrBlBjBCZ4BpBG5BkBhDlBzBDZxCrD","oiC8wDYjB6BVqCCoCYoBFaKyBmCcU","uiC9hBE7BYZOpB4CrCuCjBKTuBXJfcvBRTB9CXvB","gjCxTkBjBwBF8B9B2BX6DV6BQwBJ4BKaFkD_B3BxB","6wCwxHtD7BrBBtBWvB9BjBRpBEvCkB","0kCzSW0B0BkB","mpC1uHVyBhEmEHkBUgB","6uCtlDbtFXvBnCLjDjBpCI","0lChnCoCmC4CS-BaI-BwBkCPiBSUE2BoB0CBc","6oCw5D9ByC","mnC69CayB","uxC2yDMlCtCtC3BhBP9BhBlBXRTYpBHvBnBVO","4nCvqFMrCgBRoDAuEzB8CgByBL","8nCj-HSuBC-BLiBnBgBHiBuBwBFuES6BkCiDIsD","2oCt-KRiBAcmCoDGgDsDgDYmBhBqBWwC-B6BsBU","uqCg2DEhBxBR","gpChhGsBS4BEyB0B8BSkBiBiBK2CXoCEmEVmBGoCoBiFBf8EM0CD-COoB","gpC7gGcGAc2B-CFmDasC6BkD-C4DOoB","gpC7gGoBbUdaJwBtCqBbYjBiBNQd-BD0CQiDL0CzBA9B","mpCloC2BmCkBQkB0C","spCu1DgBmB","sqC02DZCKWLoB","gxCjsHnB1BrCrBfhB3BAbiB","8pCryBwBIaS4C6CKa4BcE4BqByBDaciCDcsCiCayB","2vCx4B7BOpC8BdqDVS","gqCrmJ2B0B4DsC8CgBoC-C6CyB6BoDuBYsB8BiC-B4D8BqC8C","qqC1vEoDqBqCJkBI","sqC02DmCYkC0BUB8BkB-BUb1CtBXFZWXCVLdGpB","grClkINjC1BpCEtBa7BDbnBdPpBWjCBd9BvChBxEKdiCxB0BzEM5DexB","irC1-CoD2FUUyBQWmD-BeasC4BuBSmCwBD","mrChkIC2CW8BcE","isCyqEWVwBnDuBDU9BgChBI5E","ksCx1GkCT0BC6Gb4DhCsFR","osC5iB6E8BoCnB-CF","wwC0xKRTCVnBBXfZJYhBfxBD5BLV","wsCipGmBf-CJ","0sC0pKCkCa-BLwBkBayBUO8B4B6BBmBOO","0sCm3DgGmD","4sC_DoFlC","6sCr_HGwBmB2BO4BN8BKuByBSyB2BgCO6CDyCyBcsB","6sCr_HwCdoDOWGuB0B6BEuBmBsBGsFxC","gtC7iCyBUqC6C8BgBgF6D4CMuBY0BDYOKpBkBZ7B7EH5B","svCyqHlBkCMqBLmBdiB","uyC3zCK9B3B9D_B5CBpBpB9B","0uCz_JIsBuBwBCyBNWAqCZYCoBpBsBAiCesBKuDQqBzBuBH0B","o3CvuCnD4BjDOjCwBbiBCO","kuCnpJmBFkGqBiCViCBsC_B-BV","81Cr_JvCS3EZ","6uCnmDeEkEhCoD1FsIpFoCjDwD5CyK7G","gvChmDHoEhBsBLoBsCEoBZwB0BoHUwBQejByBA0Cd6BKoCzB0BLmBC0Ce6BiBqDO","ovCo2GSuB","wvC03G4ByCwB4DqC8BY0CmC6BkByCkBUyFyBaUamCyBmCI2C","2vCx4ByCFqDnBSLOhB","syCg2KQiCdkCL0DPapBa","wwC0xKmBH8BqBckBkCiB-BDeKEyBmBESYRQKW","u0CnbVRdjChCxCBhD","60C62HtC3BzBxD","00CiOSiCLoC9D0G","gxCi6CFgBuBUkBJgBhB","mxC2YRgBDuBcsEH0CoByELwD","s5C_oJLgBI2DP6BO-B1BiD5FkENe","mxDunBjClEnB9HlH7GjCtEJnEdxFvBrDN9BxBrCvD3ClKVRHDT","28Cg4KrBWzFsEpBIBRNBtCkB","yxC5rKG-BMUA2BackBMiB6BSuDDmBKQ","yxC5rKMN4CO6BFsCiBuCSuDE","0xCi7CPwEa-BJkC","i7CrsGzBH_BlDAtGJrBnBlBT7DfvBZvCKhF_B7CJ7BMnB","8xCnGuBtByBpCgBtCGzBarBWnCsBtBM9D","-1C6qC_BKZgBUePYGwBZwBwBuDlB6BA0BX2B","qyCwY-CEoBH","mzCVK4Eb8BWwCFyB","ozCp_K6C2B8FesBB4Cf","giDi5Gd6BNoCrBcXsC3BgBjB6BtBkBjDmE1DqD","o-C3uBLN7BDlDfjCOjDB","q0CsTkB2DyCgDYiCQQ","w0C6wGOnBaa","q9Ci3H3Gb5BW","u3Co7H9BvCV9B","80C5rImBlB4DX","43CgpDfHrBQ","41CuuH6CVsCoB0CUkCiBoDDyB2B","81Cr_J2CsCSqB8BGiBayBMmBwB","81Cha-C8BUgB","w_CuJrB2BxCwEJqDVgC3B8BtCyB","y2CoqDEfUdyBf","02Co-DqCgB6CkDiCcgCkCUsC","22ChoIWwBKmF4ByCGgBDgFRqBOqE","k3C3uF0BMaDuBpBmB3BS9BMtFuB1CaT","03C5tCHqD","03C5tC8BeeeEmB","03C5tCWhC6DvCqBzBkGnD4GxHyBdexBiD7B-B_CyCzC6ElDsCIYJ-B9B-CnB0F1E6CdgDlD","y4Cm5CqBCeQqBbwBKyBsBkDX8BSuDEQaiBRsBHcOB0D","-_Cx-FSnCStFYnChBhDJ5BGjBSdG1Db9BX9DIXiBRGNJd3B7BVnBsB9CG7F_DzHlBrBxBRNd","o5CucakBeB0BoBoCJwIqC6B-BmG6DewB","q5CnUoCmCyBcY4ByBEwGsEsCoDoFoFoCsBuCcuBmB","q5CrtII0CaqC","s5Cy6K2B7B","s5ChXwCVyCzBejByBRsDhC0CFqCnBMEGa","i8Cg2HVnBjBT","khDttGhGiB","i7C24K0Bf","q8CxqCaPoBF2CKsFFyDmBiDKiCcsEWWM","y8CnvIArCXjE6B_BsBEWJG9CexEb5DU7BbpDOrD","g-CpgLYiCkBQ","m-Ch5BgCyBciDWWUsBoFoDiB8BUK","o-C8lCsBX","6nDs7GnC4CjBQpBoC_BwBjBiCZGZgE","ggD59Ke-CCiDd2EAmCPoBI8CfuBHkB","2-Cj_HkDJ8DjBkEoBkBL2BzBYB","2kDrnIXeZiCxBgBFchBUDgBlBSJmB","m_Cp9JK8BVmEkCwGSkE","6mD7JHiFemFCqD1CgDnE4BjBe","6wD-4KzCkBlBmBbM7BFZQZ2BdgB3EsCrBgBtB6BNmB","4_C8oH2BtCb3C","ggD4hMwCa","qmDlwBRuBvBanBI_CT","ggDpuBSyBToECoC","yhDv1BfQfmBMmBBwBboCgBS","2qD3qB1COHqBjB-BjBFvFgB","ggDnmBI0Ce8BLiBYemBAJiBsBgC","ogD73IyBFqDckFQ","sgDonEMcLiEOyCmC4D8BqB6D-D2DkCsBGcoBmBBsBW","0gD4nELoFwBuDT8CiBsCuCamBuB2E6C-CkB","qkDunEXS9CJ","mwDurLpBM5DhBvC3C1CN1C1BrCP","mhDumHwCI0BNUekBDeUeCoB2BkBvByHN","4hD4wE6BoCgDiB8BF-C9B","8hDlsJoCD4CyB8CgD4BMqCsBgCCcM4GiImB0DqBYD6BW0B","kuDytKpBIlCkBtBDJQlBKdkBxBflBaVA5BwBoBqCVkB9BYR2BbSMWoBBMOmBEISEqBLwBkB-BNmC","wjD98FWlEiC9B8C1HIvBFtDiBR","0jD-jMWa4BEeSU4BYc","oqD12IpD-DJ2BbU1BGHKNsBSoDCiCJU","gkD73DkJ4G4CmBuCMuCuC4EuCwB4BSgDOYuCDsCSW2BcaAsCiB8B","4qDh_C5BzEnBhCjBNfzBDzBxBzBVzBVnFjDpBIPpBtB5CVlBbcEOTmCXeM6BDsBdqBGgBS","8lDs-HiBYqD6DcqFMSaKuBgCaKyBD4BegCO8B8BcQwCKqCkCqBiD0B-GUkB6B2BoC8D2B0HqBmC","imD0nLB6B8BuBcmBuDewCjB","kmD1KU_BmBrB8CnB","8vDmsElBDtC1B7FK","ymDk7DuBf","ioDnODXZXFVmBxDK3C","qoDrWiBzDE1COjB","kpDwlKSoBUIAUaGoBkBEqB2BUM8BNa","mpD5sBwDuDW2B-DkCuBM","ssDo8ExD0COO","2pD3dWK2BBsCmBwDNgBTqErEoBT","8qDzrBX8BF0BGqCYoCC-CNgCXmB","4qDnPwCxBqBcsCDmEhCkBfgBnDC_GwBrF","gzD4oHlB4ChBuBlC8BpCQTST2BD-B","srD63DuBqCO8BB0BTQNkBCsCgCuDU6B","4sDg-EZelCJHSGUyFsFkHwD","qtDu7DSCoBgBuCTqFOiBaGYZ0BMwBwBI2DgC-BN6BI","yvDntDNpDgCpCInEoBnCGpB_BnDDtDdjBjCf","iuD2b0CtBkChCmDjB","kuDytKtC6CKuDmBUO2B2CoBsBN","wzDmvKnBnBtCN1BC","wuD69GoDD6ChB4BesBCiBJc1BcP2CFyBUIiBFoBrB2CxC2BvCqClE-B","yuD2mEwBiCFuD","gwDujDE3CLnBdd","ivDp-CIUcMN-CGgBSUqCmBiBiCIgE5B6CFwBW0C8BmC","svD6-C8DN","gxDjlDnBjDxBtBRfALwBnBOjB","0vD9_DiBUiC1ByCK0GzCmCjC-CAqDrBoBKuCgCqCwD","8zD64EfgCjDuBA4E","-vDisEmBiCN0BO6B-B-C","gwD23EcEkCgBsBE","iwD-oEaCuBoB-Be8DmD2CeqC-BiBGwBZ6CSwCT8BwBgDE8DgD2BCQK","kwDh9CLrDQnD","mwDl9CiBW6BIqJzBoLCiEqB2BiB","qwDgsCgCEkE0B2CCkBNqDvC0CK8BtByCIyCnBkDPmCGwBXwCPuCK8BiBqBvB4C5BuCN6ChBgBIUgB","qyDuwDWdkBVgCA","4zDmxDRPbD","yyDplBgFAwBoB","4yDq-CgDCqCSuDL6GwBmB8BDUZcMmB4I6ES4BqD0B2CUsEyD0BUO2B0CKSmBtB8BuBoCeS-BXmBBgDeWaMuC","i4Di3B7B6BtBR7BpB","y1Di_KTL5BH","mzD00EqBWVwCGc","2gEwFLhBXblF9CvFWrBP","2zDmBQmD8B8DHqBI8BP6Be8CX6B","k0D3mCCvCmBaMiC","slEy5HjBlBjGlD5EhCvBElCjBtB3B","o0DuwHMhEF_C","o0D7mCXiB3BeVaFaMiD9B-CByCWkC2BoCQoByBWeiB2CoH8B6BIgBHwC","s0D84EcO2CIa8D8BoCmCsBiBHWIiCsC2D-CsB4C0B2BO0C","s0DymHtBsBMgBqBOkBtB","s0DzRsBSiDnBiEAkD5BwB5BiFxD","62DynBNmBnBKPW","00D6wBwB4Ba0C0H-JyD2GsB4B-BqBsEoEM0BkB0BCgC","g1DqmL4BvBKlBlBB","m1DjRwCDuDpB6BQwCpBsBEiDqB2BqCMLuDdmCK-CJ","o1D4tBSmBCyD0ByDyB6BqB0CqC8BgDMoBV-BKsDVyCrBoExB","q1DisEhBWY6BM6CiBmBiCqBEyEdOAiB","8pEh4BjE6DLPzBApBMrCLrBXlCNrE8BXcnBOTa","kqE7lDpBuB1D0G_CkC_B0CJqBQoCd6IjDcrG6CJQA-B","01DnnCeUkBqC4DkB6B6BGwB8BmD","s2DsoFqBHalB","u2DoQqBIOgB","02DipFoBuCZEAoBoBgBwDM0E9BkF-CiBD","m3DgSnBqE4B0E0BuCT-F","o3D8yHFkCsBsD0C8C","k8Du8EVkEc8BAiBlCwChCc","05DnkBd8B","64DrjBkBxBoBfgDf6D_BkCvB6CD8DZ-DAwBX","o_Dx8BDmGR6B5BqCA-D5C4DfQ","2iEkkDxCd1C5BtER","i5DohBuCrCwEzF2BXmCDkBfwC5FKvBJ5BrBlCRrCCpBoBrC","05DnkBYGuByB-CkCYsBwCY","q6D8kDVxEEjBatBH5COjB","66D9yGtBnDa_B2B7BwCqD6CqCYyB","88Ds6C_BN","w9DyuItBRhBS","k7D2Q4DOiCLyBQkDiC8DGwCwB-BLoBcesBoEqCoC0C-E3BiC3BaFWaDuBMoB4CgC","u7D55GELqCfarBuBhBsBJyB5BiD_B","ixE2jIZBzBarCV1BnBjB9BrDtBlDBdOReRIVFzCpCVDdO","g8Dw-HnBhD4FPyBjBqDH","i8DitCuBgC6DuCKqCegBmB2EawB","k8DgtINccmDLqB","o9DuxEEiBiBYMc3BgFsB4BIehCHNOAa","0lEu0BZ0BBoB0BuBCkDgBuC7CmBZsBzC6BtC8ClCiBCcPIQqCH6D","4_Di9ChBzB5BjB","miE__GZhBdBZ2B7BahCqEAgBeqCGiCawCR0I","o9D8sHaQNQ","o9DqsHgClB2DB6CgBqF0C","2xEsuJrBoBjB-CF8CgBoDHuCnB8B5DwCjBoB5BkDH8DTsB7Bc5FMpBfHxC","4gEwFlCkH","o_D18BoBS4CO-BsBMaF8CKqCoB2DyB8BC2BQsBmBwBmCoBiB4Ba8CcwBwE4C4B2B0ByCqB4DsE4EsB0C","u_D3sCBiG","w_D38BoBYaDsBSmDQwBmBcoBsBS","uuEr6CrBgCfMlC8CEqBnB4DzDWjBYZmBXB7CgB","knE6FjDrBrCuBfH","4gEsjEgCmB0CEmD2BmDGsBmBAsB","iiEq8JyC-BiCEOJyB6BSFOMCY","qiE6sF2BxBIfcZCnBkBfOdyBlBaIoBH4Bf","uiEn-CiCW","yiE3dgCwBmBCsC8BgCO","kjE-sBiCnB","yjE-qHS4C","onEn-CVCbYlBD","uuEr6CtBA3CxBhDBrBhBvBHGH","glE5jJ0BD-BgC8BWONI9BoBnC","slEy5HoEfgBTatBqBpEmC7B","ylE30B6D9CqBPmEgC8DgBuJV","6lE3ZoCDgCbgDY6BRyExCgDgBmBDqBRqC5B2D1B","6qE80ItBJfK_BN","0mEgvF8BW0BBgBMsEqEuDgC-BU6BwB2CiB","8mEu3I4EC","gnEoqFgDO4BNGjBhBzC","mnE9kEgB-BSuC4CyE","unEmrF0D4BgEuBqBGoBJ","wnE0jJ8BvBoCJ2EcsCc6B2B4DIgCkB","isE4pFH0DJc5DgB","4nEoPcAsCxB4BMYTyBvCNzCU7E","upEgvJgBEwDb4BKiBPcO","wqEm4HI8BmB0CxBiDVKEcLW","4pErhEsCkByBuBqHgCmBH8BmBwCK","yqExjCbsHCmE","6pE5lDKW-B0BmCyDQ0BA4C","wtE9nD3BuB3BU","kqEiFSQqCO2Bc4EB6BeiCIqBiB2BwD","kqE7ZYqCG8CsBgBGSgBOc4B","sqE8oJmD4CgB6BmBOSeEgB","0qE7ZgCgBiBiBsCaiCqBqCK-C0B4BA2BU2BG","w8E9SjBtCzBvBpBP1BKjC_B3BjB5BPtEajBHbI","w0EqB5EkCtBqBtCbbE","grEwmFFpBUb2CU","2yE7DnC3B7BNnCInBX","srE9hEHgDO0C","2uEu5BQwBoBoC2CgDI4CuBkDGuBVmEjB4BvDsCzCWzBkB5BMZYBqBMSwCI","-tE8rDuBxDbpDD_CPXtBVNfBlDgBrCGtBtB_D","-rEinB2BqBsBI0DpCgDHwBvBqBWkBf-BE4BTuBnB6BtDkCpC","2sEz3DBXUL0BFyEQeJiCxC-BR2EhE","6sEopE-BSyC4DwCuBYFuB5BgDScFyB_B8BLwB5BmBPqCM2CyB8BqCkCiBKHNlBEpBrCvCDpBQnBqFzCuESkD2BYCUPsB3CAXZPwBvBU3C","8sE6rEgBHWWQsBHcWuBYWWOSH-BUmC0BV2CMiBaIIO","0uEqlEvB6C","otEyoERqBYkCjBmBDwBS-B6BmB","stEt7C2BoBmBK","stEt7CqEJsD-BqCIwBgBkBHuCrB0CDoF8B2CuB4BoCiFG","ytE9nDgDpBgBCuBhB4BJ-CxCkBF2BIyBL0DvC0BDyBfYG","yvEvoDlBFGThB9BOdeZLxBU9CaXvB7CLnD","kuEyrDNqBjBuBzC0BRW6BgCCsGyBiFqBsC","kuEglFaKqBVLvCS5ByBjCwBVQb","kuE4mE2BEWJsBQgDrBgCckBpBFZW7BiCAqBXKdd7BkBvBGd","muEgsDkBjCKtB","uuEr6CURHLiBN0BtCmCjC2DrBuFvDa3BBtCoB1BYFY5BqBnBO3Baf","wuE9QewBFsBU0BuB6B","wuE9QmBJsBmBuDKoBPaI-BbAROA","0uE4xEqBgBWmBBabsBGe2DwDSoC","qvEmoDiCVqD5BwFfuDG","8vEiwHcJiGoCgEkD6C2B","iwEhsBwCwB2BCsGhE4ELuDvCyCX","kwEj6CoBqC8C8CaoBuC6B0CqDKgBFsDWmC","owEjsBmB7CsCxBQ5CgB5B","qxEzKLSIe-CuD","qxEzKuCS4DjByCkBsCI8BY","qxE5jCkCrCeRuHnBqEWmCHuF-ByBEoBX6BtCuBjByDQ4BH-DzB-CH","uxEkuFgDTkBuBgBUsEA-CS","o5E0_HzDD9BWlBiB7F-KBkBa0CDepCqDBwBOmBe2BqBqBsBUgDB4B6BoBMec-CsBWiBC6CemCDuCPwBS4BBU7DMzD4BnBgB","kzE-5EQlBsDlBwBUoDoCUC2BT","q3Ei2FbfhBJnCI","26EhCJPPDpEBpClB","qzEhjLMlBUD0D3CsBP0GAQTEZ","84EnRhCwDFkDViCPYvBgB","0-E_fzC7B_CvBhCLhBpBbFFvCZtC","k0EymBwBqDYwEmB0CLiCS4BfuBNkC","67EknF3BxBhB1BpBdPvChD1D","69E9iKMNAbzBhEuBjFtBnEzBnCpDxHtB9F3B1DMhC","i1EaMkC2BoDD8B","igFxS3CD9EXvCiB","q3E81FSkCqBiBD4BMWoCewC2B4BQSOOiB4CkB-C4B","84E73CXmBBqDNOEO","83EnhLIWuCS2E-DoBCwBeGKNWSmBgD4DiBUgC-DwBWmDM2Be","64E7QwBjDkC3BiFlB","g5Eu_H0H5BwDJiExC","k5EugIBPoBFDtBmB7DJtCO5B","q5EPiCsB4B4EmBgBEoBXsE","u5Ey_HuDwB6Da8FbyECkCY","28Ew2FEUPc5CuB","25E5B2C_BuCA8BbcYKqByBoBUF","-5EzsK4DqB","y6Ex7DmBW6DiI2D8B4BoC-CF6BoEwBiCW4EBgCPMRkDDiEgDyF","6_E5FGU_BgBnBsBpBKZS","-6E_nCgB4FUiBmCyB6C0E","irF95CpE2ClD2CFQOgBLiB9B4C3BqBZkBRkF9CqD","o-E3QlBsChDuDIwCkCoF","s8E65EAYSYqBI6B2BIc","24FvwKjCIvCoB3CkDvEuD9BmDtEgB1CyBlCOfejED","soF3vJtD3FtDzDpCnBVXhCrEA9B","49ExjKlBgBDkB","w8E9SoBuBiBQ","y8EwrEiBLaf","sjF6iF9BC3B0DjDDXUN-BGkBqC-BW0BN0BK4DzB2CBc","0nF-wDxCXrBA7C6BlBAzBUlBuB","qnFxtEZ6BvJ0L","q9EoMqCwBuB2BOBkC5B0BWmBAqBYoCN","u9E4jDsBhBoChBsCrFsCjC","09EmwFkBmBuCcwBqBK-BYIOcF0DMgCyBiCyBKuBuByBG8DLejBqDNqBrB8BX","09E82HoJuDiCsBoC4C8DwGmC6CmBGuClB","o1FlgKjJ_D9DX1G7D5D1C","g-EvtK2CvFgH9GiE9C","2mF1yBfYnDiK7D8FNoC","k-E3fYoBQqC-B4E","yiFlpEeewBmDB0B1BkEYkBHqCRYGeLiBnBkBTmBxBYrBC","4uFxuKtCO5DsBrIyBrBgB","k_EjRMmCXiBO2BfsB0BiF","0hF9VlB6BlB-C","qhFtXekEVkCFyCTctBS","y_E7QgCMgBeWBwBcuBKeN4EWkCFyBcAsB","y_E-kCmBuBqDKsDqC","8lFk9DByBvC6CjDS3B0BNeN8CYwBgBwGJajBeCyCpByBLuBoB6BIkB-BE","6_Ex6JpB0BpBcdCkBwBO-C2B6BSCKlBkBnBwBNkDyCqBO","wiF7xEvBrB5BGDwCca","6uF1JZsBlDgB7CA1BSrBFTW9CkBjBF","8uFnO_CjDpCbpCPpEH1CS","giF6dB5EpBvDM5F","mhF--EqBM4ByB","shF3W2BdoDAqBxCqCfUV8CxBoBB8BhBsCGcM","0hGl4DUbHR_CjFD5DlBP1ChDxDO5BFvJxCpBd5D_D9CR1C1BlBWpB0BRmBDyBWwByCqCMWDQ","2hFp7BIgDgCqC","-hFh8ByBxDsDrDoBpC","iiFh8B1CqEpD-BuD6B2DEuCqB","0jFtwEjBtB","mmFx0ElBkBEK3BOba","wiF4coDS","knFohFrCJvB8B","ioFhpJhBiBvBEjCqB","2jF3wDcJ0B7B8BDiClB-BNgD9BuDfgCGiDhB4CckBAuBzBcH8DqB","0mFtyBJwCXiC5ByB","gkFm9DJTCnCJPIjDiCzE8BjB","skFm-EuCqBC0B","klF7tEcnCiBdkBFyBsBU4BGiCVkCxBwBfIpBHlBnB","4rF1_K5BjCpDzGzBrB","slFod-GGwB4BiBG8C0DoCmBIcLoEc-B_BgDA4DUuC","2lFsdX7GWhB-BTG_F","8lFnyBYC4CsBmBE","mnFi8BoBdqBxCMlDTrBQb5BjCFpBedTrBlBlBtDzBVZDbMlByB3BcnCO3CFvD","mmFx0E2BgFNyB","mmFx0E-CzD0B3C0B1DmBjEBlET9DwBC","ymF6iGiBEyBuBmGyCqCJsBmBgC4CaGYNgB-BiCaMCUzBwCvCc5D","g6FtrCxBkDlDoD9CmBtD0FfwEnHqH","0mF2_CQyBpBwCSkFTyBIcgBoBOsBCkBPkC","4mF0iGGLuBZiBBWTkB1DXTc1BRxCiChDY7E8BhDed","k_FwlEXApBdhBHnBkBhCc_BiCT-C3B0BGqDWuCZSD8BVqBRGjBTPMW8CrC-DnDkBfsB9BY3BDXT","inFohFwB4BckDUeuBQoBuBiDI","opFytEyByCkCmF3BmDpC6BvBkCT8BM8C","mnFytC8FD6ChC0FnB","wsF9jElDvBlBrBlBhEB1BOhB","snF1tEkB3BsBT-ETgBc2CBoElBuECyCL-FvC-EB6BXmEYgC0B0DgB","qoF3sEbnB","unF_tEoBtB","0nF-wDqBBqDciDTQhBDnBnBjBjBGHHSnBuB3BEX","0nFzlCgCYqCqCwCMuDT","2nFqPPvCIlBsD_CY1BcZ8BtFmCbKVJ_BatBBXZvBBpB1B7B","6nFylESrCqBhCKtFsB1CHThBJPRvB_DErC","-nF9wJsBoBBxB","goFwxDuCQiDiD","goF5uDyBhCqBpDjC3FDxBUhBkF_EFX1BzB","4rFlvJHoC1B8BWgBhCM","yrFzwFAtHtBnDxBxBHzBEjD","orFl-D7B_BJlCaXIrBaVH9BpBvCZxC","wsFn6GewDbcXsBE8FhCkDU2DlB2CHoD","itF23B1DkE","w4F04B3CwCtCb5BUtBgBvErBjBGbU","-jG9jKd4BlDgDtBSlEMnBU_CsCrGwGvCgBnBcjCqD","-pF6tCiCqBiBIuC-CmBcwBCKQAsBgCkDW8BSkDoDuC","-qF--CYvCxB5DAzBSzBNvBItDRzC","-pF6tCHxBVtBWpClBrEMlEsBvC","sqFpwBOXgBP0FdyCjB8CU4CBiGzC","w1FkjF3BlBlBJ7BGbShBZvBQzCXFlB","yqFvwBiCAwBUsB4BqBuC6BSsG4F","8qFp0DiCmBawB2BYwBDoCY2DI-CiByB6FOWcOQmC4BwB","8qFz5CuCdeGwC5BwBE4BkBgBG","irFl0JsB1C-DvEuBrCwDvCoBvBcpDqBhBIVB3G","orFmpIyBckELqBVOlB","orF1kKAyBwB4DAsBQuBV6BEoBPsBMiC","swFw-BjFvC","urF-3DuB5BwBP","q9G1zFjBT1BF9EsBxBA_BdzCpCpEbxNuBvCc7C-BvDU7FqCbCpCT","4tFhrFlCxF","0rF1_KSPqBjDgCvB-EbsBEyBhB4EhBoCIuBdmCQ2CHgD7BiEdsCA","-0F3xKlF7BxBhCnBK3BzDUhE","-7F12GIiCvCU1CiDpC8BlBIjDZzCsB7BT","u0GnzGbTlBF9CMhDuBrFWvDjBzE1D9BfxBD1BcXBrBThDVvD1CzBO5BJbU","yxFm2ExBvBpBgB7BX","-sFhOgDPmCYyBD-B0BmCYkCrB4CK0CJuEnCyBJuCewBvBkCtB4BDiDnBsCCaM","04F_gC7F7BxC7CpBRbvBrCjCFROPCfX1CcxCiBtBIlB","utF4hIL8CxB8CHmBS0CyBkB","ywF22DjD1B","w0FyvEVLvCcxCrBnBJ","wtFsuEjBMlBLTaVjBVLqBRiDCKQLW","6tF_qF2BsC0DqD0BqEmDmDmC2DOgD2C0COkD","6tFx0C8DkE0F2CUcBsB","qzFjhHnEgChBoCFoC","u1FkqCgBlBgBlCB9DmBzEDZPPlBBjBtB3BX5BG9BgBjBTjBI","muF_hEUuCwB6BB0Ba6BJgB4BsCSqCA0DeqBLwDKUX0BO-BJkCOkEQmB2BgBQcoC6B","uxFi-DhCvDflF","4uFxuKgI7B","-uFrLD8B","swF0sFRrD","6vFopFMvBkB1BwBVsBvB4BV","8vFpLFxE2BtCtBxCAzB-B3BEnD2D5FSxDwBvBqBP","iwF-pFNMGYe2B","y3FohChCNjFpC","2_Fi1DXqB3De3BdtC4BtBQtBD3D5B","wwFusFMeuBIKOB4BSyBT0CWwBwCsDK4EUyB0DmEgFyDa2BqBVaE","4mG-XvEYzBfZCxCyCTqDrBgCtBQ3CFhDehDwB","-wF9rLBciBkCFqBwB6B","kjHnNhDoB7BuBTgBT-ClCqB_BRvBOnEEbR3B3CjDlBhCsB_BLdO3B0DpBgB1JFlDrBzDoB3DoD","04F_gCbwBf0DjCiDGgCtBoDAwBQ6BJqCT0CVS","w0F_lLSsBuDuEMsB6BkBCsBwCsBSsCYoB","-gGgxBxBvBBtDTrBlBlB3BJhHyC","g1F36C4B-B-BKiHuCUFcUiCOGoBnBkGOsC","g1F36CST6BPqBf","28Fp8E9DmH_B-B1BwC","omGtxJflEpBzBxG7CrDjD3E9C","s1FrwJWYAQfcc6BA4BqBeiB2B4BYsBwB","g3FusEpBZ","81F4rEqEaiGgE2BU4BE","81Fs5FwCHAvBmBbCjBd7CCRQLmDOkBcyBmC0CSQO","k2FzgJmC3BwCpDUD","4hG7-HpCbdALWGqB1DyBZsBduDzC4D","u2FjmERaKwCyB0BO0BnBsDSwBCuC","u2FsqGgBNJ1BMV6EdwC3CS5CRxDGrC4BNURc3CDrB","q_FipCzBMjBD5BU3CfrBS","wvGu6B5CWlBczB-B3CBnCQzCgCvIkBlCH","23Fy9DW_BF1B9BvClBpCzBhBEhDXblBLEvCpBhCL3BkBpCkH1G6BfkCH","k6FzuDtCjK","y5G_pD3HgBxD8BnOqQ3B2DrCqCX-B_C6B","o4FnoCRgCC4BgCuG0BqDqCoC0B2C","k_FjmCjC6Bd8BtDuB","24F78COQuBI","24F78C-BXiDRmFK4Ca","05FnmEwBrFc9Bab3BjFpC1B","-4FhnBGWHcKM2CF4BeqBD4Bc8C3BkEPwExCyBHoCK4B5B0BFYR","i5F7mBOrB4BxCM3FoBhCsC7C","m5FgoDuDqBmFgD","o5FltFJzBnBhCJpB4BrGiB7BcDKfyB5BEzDgBXlBnCStBG1C","k_FnmCX9BfNPf9CvCFG","65FrrC6KLkFfkGa0Ca8EcsBBqE9B0FV-DhB2K_FYdCV","8wGx7DpDqElCuB5C4CpByEY4DXsCrH8DnCqDRwC_DmEJgCQiCB4CrBoEmCgE","8pGngLnCgD3DsDhCuB1BEvC6BlDwF","-6FstGSGU4B-BmDeUmDa","u7F5lJoBL0BlCgBRiBKgCDkEjC8CdiDrCUpB","47Fv7EmD-BE4Ba6C2BiBUcQiE","q8F38EkBK6EXkBUuBCkBVkDNkBVuBHmBWU2BgBoBqCDsBdeAkBXkDkB2BD0CKMHNTEdYxBT5BU9DxBdIV","6kGkjB1ClBvEVTVR5B","4wG_hGFiC_B6HfgC3C2C9BkIjDyDlCwD_F2GdyB","-xGl8J1BLxCa9DyC3EqH_B4BtByD_BsCjC2BTmB","68F_2GT3BxE7E9BvEATYVuDnCEyCoB2B2BgB0BQwCwC0CacsBIsBakBUsCWgByBcmCEwBqBgCA","-8F0NgED","-8F1vK-BmBmBuB8E4DwCKuBY","6_F1MHsBKUtCiBCiBV4BQsBoBsBFmCXS","49FzuEQuBiCyD0CyBae","89FzrCiByB-CgCwBwBkB4BC8BgCY6C0DuCsBiF0F","q-Fk9CmB0BImEUWkBDMcHkBmBqBP8CZwBKkB","6gG_zGVkBO6HhC4B","8-FghCIgBkC4CZWAoBXQL8B","0qGwjEBoCPiBNCtBZrCC9BkChBF7CpCZH","k_FwlEOmDYqCsDmDAkD","ogGw1DdgDaqCDoDdoCMsCZcQ-B","qiGxrCFuD_C8B","8lG98JhDL1DvB","ixGx3BjEBDbvBXjB9BrErBZnBtExEf5BN9B","o_Fz1BqDYiGXgEnCgEK","q_FipC0CW","mjGm8EvBgBpBGTYLJ","ssGqhEjEhDnCjBnEhEPhB1BvB","6hGqsDAsC7BgCLiDVkBW0B","0mGq7C0BuB6BOS0BV6CkDoCeuBNiCrB2BLoCbmBckC9BgDbG_BHpCM_EqD","sgGp1BqBwDDoEMmCgBuB8BiBOsByCsED6BQ4BgCsBkCUgBYyBwFiBiBoCgBuB0C","wgG05CuE7EgEjDiCjC6C9B2D7B","wtG1zIPyBjD4E_BuBnGyD","-nGjqDrBL7D5DRvC1BjDCtBkB5C","0hGl4D0DX6G1C6BLmEUyGHqGY","6hG41FQVoBH8DGYUU0BFmC","spG2xD3BnDdI_BvBrBJXGXX","-hG4pCCcYgBFYSuBdoBuByCS0D","0vGmoCWauBSDyBNavCL1DjB3CxBxEdfUXmB","qqG2-G1BlEb1F5ClExB7DpBlCDtC","uiGi_EL2CYkBM0B-BuCMgBPO9CDJ2BM-BqBkBW2BgBIOYI8BHuBPWGe","4iGggC2BqB8CgDgCMqFoDmBuCac8DqB6BCSuCcYmBCkDbyD6B2EC0BgBqBsBoDKmBJ0B7BiBM","ilG08EXEjBR","spG5sIWiDP4DpGuG","2jGqxEqCPyB3BqBZyDT-BSoCRsBYwBH","uoGk9EdjBZlCvB7BH7ClB1BBhC","8jGjkKkBzBoDvCiBBqCeoHSkBNgBb","qkGkvGccsBS8BJuBQODexBQLiBGuBNwBzBoBHQMkBXkCOSJ0BG","skGlyIoCVkDEWN2BrD","ulG7hIWqBwBgB6DM0E-BwCF","2lGmMyCQ","8lG98JGgDgBaKsBsBGwCuDeE","q0G_lK5BTlBezBoCvBY9BmCpF0ChBe","omG8lBuEP0BZ0BxB6BLsBYqBIekB6DiCiBB","wmGj0E2GxR","wmG-lBkBXkBhD0DvFJ3BanBEfVhF","ymGxlBOiBiBa6EUBgBjB2C","itG7vGhBSXkBnCsBrC6C","qqGtoBOlD3BjCDpCvBzBE7BNtB","inGrqGgCUsC2D4BiBmEKuDdkEK","mnGzoD4BGgGvBmCMWS","izG37IJkD9B4B1BQvHK","m_I8NpCO7BnB1BH7DclG9B3DUvBiBpBmCEiBgBmBfmBUiBzDkDTmBT-CTWlEJ9BXrBgBpDRvIgBbJrBvBxBChBP9D5DlDUVJbrBxCRX3BfCxBxCtBTpBG5DsCrFIvEczCyDlDYlDiCb0BEYkBcQ2CByCsB4C-BuG","-2G63EnBG_CgCjDOvBW5CjBdChBmBb8B","mrG71DBbpC7BIZPb","0oGy5FqBfsBQiBZqBK","urGg2GPALQBsC3BmB","opG_vJkCrCgEtC8BNyBEuBS","upGuhES0BwCiB","0jHq0HZsEiBoCG6BzB0BCYcwBHkBRQ_BB1EtD5BB1DWjCfpDXxCQ7B7BnBJ5BG","ypG4hHkCa","ypGwxDWSOefsDK8CwB-DuC0D","44G87GpDQjBkBhBKZH_BrDVCnBVRENRVMnBZ_BC","8pGngLFoEsB4BOwBjBgDKyCqEsGiE0BgCiD","4tG7rLK0ClB6ElC4CZuB","iqGmzHmB0C4CWuBwBuBqCOmCmE0CmCmEiDyCagC","kqGmzHzBqCJqB2BsFFoDgE-DiD0BuCG0BcsBwBcMoBiCQHGrBMHcK8BX8CW2EPc0B0EiEwB8B","yqGuqH6CKgChBkCJSd","2qG9iDcqDqBiCA6CZmB2BmCEaRwBG6EQkBDiBcoB","2qG9iDrBftBhDbdQfAxGoBtDuC9C","2qG9iDgBSyDGW0B0EoC-CCiBVoBAuBXsCGoEV4CWqBFYUmCWuDOwEDkBUU8BwB-BKyB","i2Gl2DIkEYeEkCOKEoBcsBAoBUiBLGbDfZnB9B1CpCbnB_CtBFRtBfd5BtBhB","qrGlxLqBmEiBiC","yzG9SVuCf-BceBqCgBBGiBfmCzC2DCyBWyBMiCzB4BI2BdoEtDoD","-rGo7CgEBmCzBsCHkDhBiCUyEU-GV8C4BqEhBaG2ByBkCCsBa","msGv2I8B5BgCf","ysGqhEA0DrB6CXoEdsC-B2BR2BESYK6CDuBoBOkClB8BA2C","0sGuuHsBW4B0CkCeyCyEP4CWaaIQH2BamBmC","2sGpzJiDoD","gtGyhEkB8CSKmBqCQGqC2C","mtGmhEexBmCd6BxDyB3BqBR0DFmBR8BzBFjC7BrEVhFvB5DBlBWjB","otGx3IFwCOmBYS","0tG_vGOpBgDzBuDnB","2tGy4F2DqBiBoBQoB","2tGy4FmFpE4BZ4BFsBWe-B-DWiCH4BW0CqDM6BUa","-3G4kDdArBqB7CrB1EU","41GgxB-BgCY-Bb8EAoDVsBxBQPQnB6C7CetB6F","y2GtjC5BA_B_B5CpEV9C","svGw6BmDC8EiB4BsBmCSuBc","82Gi0B1BqBBuBZObLPEtD4D","k4G5wKPzBpCnEErGlB1F7B_D9B1Bb9C","4vGprLkDTyFtE","6vGyEKSUAiBpB0FzBaCwCsB","20HrRAYdsBjD6BvIkIAaUwBHuCMkBegBKyBTsClBiCjBQjDMfsB_BuBDqB3CpBpCzB1DyC9BGfgCjCIoB-DQmDTkDBsCJejDqETkC","mwGwlHmBYEmBgBkB","ywGr6I-BsB8DqEuBWmCJyC-CmCI-EkH6C0BmCHgBKgE2DuEiB","49GzqIbV5BM3BTjDInBZTzBTRQdBRhChDBtBlBpBK_BRhC","-zGtxGjC-ErB-BQkGFuC","8wGx3B4GwCiCuB","q5GgqGRkCPMjCApBUxByBrCkD","ixGqFQeIqCkBsBKuCUkBBiB","mxG_xJBxC","82Gn3JbpCpC3BrChB","8zGpSLwBdWHYrBQWgBHOlDcLaKegD-CWwB","8xG-mEKWFwBWkCJciBmC","u3G3xGTUZEpCRtBfHtB","q6G5xEKqDYgC2BmCuBYrBBhEqBB-BnBiDlEoGtBwB","qyGm6E2CyDiBW","wyGl9HwBXyCtDoB1DgDpBqB9B6BtBMhDyB5DEhBN_BWlBEzB2BtBuBjCejC6BNanB","44G2lHjBF1CatB6BdM","-yGu8FXoBByBKeqB0B2B0BqBa0CAcK0BwBeuB","u-G1-ElCsEpD4DjCwBxCgEN4BDoER0B","mzGvpEjCuDT4CqB4D6BwC","46HrSpDD1G-CvFMnCkBlFiBVDJPBtDpB5B1BZpCRjDFrFqChBGTL","uzGkuES0B","s0GvfNIUyBFwBSmDNiEhBwC","yzGi0FDxBcnBL_BUX","w9H74K_B7BfDjBX7GtBZnCjCoBzBoCvBTdCblBlBC7BLnBZnBArCzClEzD7BlBlCFnC_BhE9BRjB","-zG6vE-BZccwBZmCCmBR","-zG-vEgBkBKqBoCYwBwC","g0GhrBSPczBI5BL3C4BzD","i0Gn8Hc3BYJWpBCvBgBvDYBQbiBZwBHoBzCkBdEN","i0G_qB0D2FtBsCVmClBoB","k0GvxE0BUcBiCfoCLgDvCoDgBqGtBqD3ByDViCZ","q0G_lKcY2B-DuBoBiByC6BgCCiB","40G1nKN2B","k2G0-EzBWViBCemB6BKoCiBUKcpBuFRMP6B","20Gr6H0C6B2BQmBBgBTgB1B0BtBc_BYV4BJ4GjDuBF-BoBkBKyFvC","20Gl7DoB-DOqEcmCC6BuBiCS4C","-1H3rGvBxBlEhBjBrCnDkB3BjBtCgC9BJvCW_B_B_BNtBlBvGfvClB","41HtgJrBZpBChDkBzDJlCuCZQzCXxFJ7EYtFgC3DApCgBxBiDfyDgBwKY4DuBiCsBuDFwDwBaOebsDe2EZkEBwCgBmDCmBwBqCoB4GXqGmC6CI4BPoBpBkB1BpBdxB","-0G48FyCmBuCTiDKmCdiCFgC9B","whH9mKxEJnEKpCRjBZ","u1G-NuC4D","s6G23IdfjBKpChBL_BThBQd","w6It3JSsCF0D1BqEFsCM0CoC-HI6IuB2FFkCb4B_N6StEgFhBSjCEjFwCzCuC5JwFrByB9BWtF4DrBqBlPkJ5CkDnD-B","i2Gu-EgBCmDyB4DYgCB6CdiBberE","k2GmpF0EkFiB6DWoBkDiD","22Gk0B8BjBmJlBqD5CuBvC2CP2CtC8Bf","g3GwsGEiEhBoCSsCB4CMSabaFeuBS-BfcBc-B0BFoCauCLO3BGbgC","k8G2wEtBgBNsCnDkEB0BaiDCgBRW","o3G3xGW8CJ8FKyB6B6CiD0C0BmDdiEQwFXyB","0-G7-FkBtBiCtBXvDrBpBrC5DPtB9C7CDXpCtB","u3GimEwCrB6EAkDNsBcyBOeuBqDlB2B4CS7ByB4BiCegCRSSoBGsBHYW-BaWF","m9G4kEZCVbZa7CQRUCQ","y3GvlB-CNsCMmCL2BjBiEbyBrB6BWuBH6CzB8Dd4ChDuDd-DagKnBsFI","03GmnBEkC","g4GuzBB5CVjCQjBEzDOfVtB","q5GjqDMYiC0BM6BlB8DIuDVmBnCoCT0BDoCSkEtBkEa4FB2CNgClB2BxB2DKkBwCsCQ8BWAMQAsBb-C","4_H0hClDXhB9CxCdR3BVDdjB1BbpCrCzBVTdjCVbbHbK5BJzBkBXMTNZIhBVdGhBNzBff3CFjDjB_CFlCXdGdVfKhC2B7ES","83Gg5CY3BQjFgBrCFxFiEhImBzBNxEGxBiDnEUxBAbb7B","wsHp4CkCQuBqBewBK-BLiDlBsCrCwIb6BzByBzE8BvBkBxBiCzCsFhBM5DDrBMrCgC","-3GnyKwC5BsB7BgDfiBpCyBvByDvFTzElCtDH1DjClE","qnIk-DrCX5EwBnFMzDF5Bd7BHPTTpDflBjBrCZzFXrC_FpHjClBnCvChBRhGEjDiBhBYhBC","s4G1yCkBCsC6B6BmDJaEkB","u4GrwL0CE6CY8CnB-CJ","u4GrwLgBhBiBjD","04G2lHsEuCwBP","w5G1zBYB6BcwBI0C6BwD2BQqBRsBES0BiCkDsC6CqHoD8C4FgDsC4B0B4BHoBQsB","y5GymBElBUrB0BPIL8B3JkB9DiBvBQtC0BrCJnBnBxB","siHp3D1BOhBcpFqIX2D","y5G_pDmCPoIZgEnB","u-G11FWwCGiGzBuC3BuHT0BpB4B","i6G4_EuBKKMeDgCUqCT6BD","06Gp4HkDU8CFmCXgDyCmDP4C0CMqC","26GyyDmCZmBEkBmBwBOOmB2C0C","46GwD6CLacsEccoBamC","66G36JiEC4H1C","66Gh7JsB_C4BVGvC0ClCSjDejBuBbmDJoElByG9D6BhC","-6GukEEfyCV4DhDYoBuCeiFPsBMsCuDaScAYPapBoB1E2BhB","g7Gr-ESY2Ba","gmH5wChE3C3BrCL1BlBpCRxC9C5D","q7G79ERUGoBgDqFAkFgCmCFoCjBwDYiEhB6EDmEcgCmCE","27Gt6GQ9B4BtCAzBMdsBnBwCXQtCaZOhBcR","qiHysGhCjBlBIpC_D","68Gu-BsCiB","i9G7yB6HjCgDG-BJiDlBoBd","m9H19FNmCpGoGnCgD9CqBjF6D9H-HnC6BX6BhEqE","u9Gn9E2DiB","4_GrwLdhBH3BjBhC","29G21I8CmB-C4CQUK2B0DyCoBkC","ukH69FPQF4BdwBRGXTVB9BqBlB-B","49GzqIOnCyBxBJ3CSZNrBUjBHhCkBFazBgBT0BnDyCTcgDX0EmB0DmDoFgD6C6D2G","qjHl4HQdHhBMZpB1BRnFRhCpC9FhBbLG","i-G61Id1BBjBmBJoBSSFkCnEuBPExBwCW8ChBiCY","ynH-W7CgC9CPdSzBHXM","4-GgpHP9DUX4BC","--GkpHWqDwBEcUGcJyBMqCsBqCYNYtCQRiBE8ByBaIgDjC","m_GvzFTLkB7BqBTuBIoBLiBIqBRwBpBgCViBrBmCNwCvBeVATgBZuCVqBxByBa2BEsBVaGMLWqBuBCWP","8_G52CyBQ-CpB6Gd4BM","mgHp4DChBcnB","8gH3uE0BYa6CsBqC","ixHqsHDrBrBvCjCvCpBJtCaxBC5C1CjBRfKjB6BpBbcxED3DuBfe1BFhBVhBhCvBPbAjBiBxB","giH_RuBf2FbkGM4DJoCYmBiB","4iHisGqBzBW_BoBXiB_B","qnHzsDR_B1BpCVvC1BlCHnEnBTNfkB1GezB","6kHs7EdyDfoB","-iH_sCqBvC8BpBqCVsBsB","gjH9jEsBhCIhDUfoD_BwCnDmEtCIbHjDYfQ7BuBXQf","sjH86FV9CKpEOjBuBbIbftEcZerC2EX4CnD","-xHsuFrG4DLUA-B1BUPqBhBWdOpBAnCwC","wjHhxL-E3B2BQuC3FYf","wjHg4EgCE-CRsBqBsCEgCxBiBlCYXoBJsCMgBP","8lH15KS-J5CkH","2jH8nIM9ByB7COpDcpBkCX4EOwBfwChDiBH","4jH5oKgB-C8DwG","-jHt_GRjC8B7CT_CGZ","ykH6lBCXYd6CXkCjC-BKuBF0BOkDhB0BdSpCNtB","6kHnoHuCvCiCjBOzBiDxEWrDV1CmBhEMdmBhB-B1CanBCX","-kH3_KeNmChC-BnEsFrD2DZuDgBqBCkDzBiCuB","kzHjwKzEzChDDvBfXnBTrC_BnBTXVnG","slH0kDNwBKkDNwBMe8B2BTyBOoHKO","slHukDoBb0B9CgBjBiDTmErC2BN","2lHl3L-B8CCUemBBcSWOsGmB-DkBJ","6lHt-ImBNgBhBQtBQIuBJoBqB","mmH8hEpD_Df7CM9BuCtCSHcc4BRyBYaqBYOyBNYrBeVcCiBeUC","8sHj4C9D0BrBkBNqBRgG","knHjuCqDU4F2C4FoDqC0CgByEuD4F","unHrsDUBIkCUcmD6BqBIG2BJkDwBwDciBgBO","2_HwhC3BmBlBCxJ7B1C5BxCChCNpCzB9BI","2nHwrJDrDUjBqBXIhB-BPIZRhB8DLmCsBmB1BUS","6nHqW-B5CgCbOVB5Ce_BbnCeJHrBiDEEtB2GlIiB9BgBxDDpCQhBdpBOTGjBX7E","goHxgCRnDD1EWvEFnB","-nH1sDgF3B-KrB2BKkDqB6DlBgEG","koH04JmDMYN","8uH5uD_BhEzDxDV3BD3B","gpHgpFQsBgBWsDA0BP","mpH4gJOzBPxDwCEYfxB9BIrDlBTU3BMtD","spHopGkBkB","4rH-iJvBhBZrB","ouHnrKDWpBgBT2F3B0D","krH1H-BgBiCE6BsC4CEkDwBwBKYkBSoCJqBGaqCmB","yrHmrDgBKCrBQXyBjBSIyGd2BfoC_C","6rHjhKgGRuC1BkDpByC3CqC5Bc3BcZkBE-CqCgCY","gsH-_JmBP8B8BoDiB0BsB","q4HjkEUOY6BEsBZsBAeyBwBayBCqBX2BC4BQyCoB2CEkB7E-GtFoJlC0C3BgD5B8B","ixH0sHvCG5CmBUmEYmC","ywH2qG7BDlBK","ytHh4LuFQ6CYoBiDeIEiCUaPkBckBKgBLwBSkC","0tHqmHcxE6B9CUnCSLqCF-BtCkBNwCDgC9B","6tHklHHmBaU","miIljHxBjBlCDTKlBB9CqBzCVlFKhExC","guHp3B0MjD0BA","6uH6hBKUwBaG6ByB0BuCmBiCOwBqB-BGHUlBeFWmCwEaauBCa2B8BI6CgCYgB","ovH07I4DmDM2BB2C","wvHlwGwD7DkD3BqBtBmCpBuClEoBlByBDmBUSa","qwHwoEP3C","6vHz7DQgBeaxByBDqFrBkEESuF2FuBEyCqB-BMyBmB6DGiBkBsDkBqBmBqDMayCmCemB-CuBkBqBqCvE6BdF","g0HwwFiCYOYBWlBgCMmCFmBhCuB5C8DTiC","qwH54E0CcwBHWdEfJZTP","2yH0rH7BvB","ssI2pHtDK9DNdITJ3CiBnBmBfL7CGPWhBD1B6CpBajBR_B3ChDC","-wHqmGkChBsCUgBD4F3BkC3BuCFwD_CoBL-C7FEvCgBL","gxHrtGmDjCcBWMkBbqDL6D9C0BH6FciBJQX","-xHkpIuBRuCSuBeuBJuBMqEmE2C2DgEIkCuBiBHgBWoBH","gyHx0C8CJgEvBwDA-CV6DU6DlByENqBTgClCgCfkEnD2BH4JSmHpC","kyHi8CqCA0BbwC2ByDNwFlF-Ba","myH7jIGuCc2BOiCyC4FoBc-Ca8B2BuCOoBwC","wzH1xFd0CM2CrB2GYyED-F","myHg8GGPJfgBFFdiBnBftC0BxE","41HrgJI-DUmBPuD1D8ELmBQ-CZgCAiCO0CakCXoC","syHr6EoCiB0FwBqEgC6COuCwB8C2C4Bc2N8CwCB","syH7iIa0CqBKkBmCkBGagBuC4GuBqCsBqE","mzHxxFSoCuDcqBoBuBS2B-C0CKmCrBmCNyEQkBRY2BBgB","mzHgjJqCuE","mzHi3BlBUvCBXI5CyCjDoBrB4B9BMzCuB1DI0CuCsCoBemBgBmCqDgCoBmBuDwFMyCmB2BwBqBmCW0B0Ce4C","qzH_vK6CXYf","o0H74EDXXT","yzH_3EFnC","gpIxoFdIzBqBtBqCrBK9B6BhBKjB4B3D0CxBgB9CSvBiBlBAlBgB","szH_5EE0BqB-DoByBC4CMgB","4pIqOdgBHcF8BaKLMCiBnCyCDuBXiCEcL-BrBOGyCLUzCR_BStBRnEE_FlD","67HuET4BIuBrDyDfqCjCkDQsC-B8BKcbkBH6BpCqCT2B","s0HxjKLCDdazBAXYdRnBuBhCNnBKbThBFlC","u5HqzEpB4BVMlBA3BlB","y3HuqERUtBQbiBEyDVoBSmCFY","y0Hwe6BsBuDwBsDHiCawBXsBD2BqBmCMgC6BoCWiCiB-CLyCYuDXmDEqCkBuB8B","00H-wGSd2DvBsBAsBWQ4BackBQ0EEoCyB4BoC","20Hg0EBoBc2DG4DbkCIwBTiBpC6BZ4B0BZ0BBwCsC4BS6ClBkBEmEoFoDQqDyCwJ2F","k1HzqH2DwCSiBkBkE-C8CqCoBekC","y1HynJkCQgCkB","w8Il5JVoBjCqBzCuDvD8C7GkE1EkFxBetEcjFkDnFWlBcTB","y-H_-FxC3DxB5DnCvBhBvCnBtB","g2Hu-DMgDlB-BFkBwCkG","y8H36BlBgDnDyEL8EjC0CoB0CFsBeqDB2BaYGYjBwFpB4C","u5HpVWSMkBRgCZStBAvBhB","s2HlvEI2CpBiDAaqB8C2B0B","22HnSyD_DiDxH0BjBiBzBOxBEjEcxBmBhBgElC-CpEuBb","22HnyKsCgCsEyCSeCkB","w5Hq9J_BMPN","k3HlyKyFrEiBnDsDrDmCnEApBVxBwB7CIxKmBvCIrDNpCnBrChBlB1BZ","q3HxxKsEgDUEMWoBaIS","s_H8vEtCrCzBbrBJhBrBvBP","23H5kEWAwCpBWjCYTGM0BBmBgB","-3HwzHHvD","g4HplCqCf6DImBdeCsDtBqBqB","o4HtDwC7C2ClBgFVkDlB8BQmBjCkGzBgE1CezB","q4HjkEyCD6FvD6ExBmBZiE_DSlB","g-H-6DPD3CiB9BkCJuB","k5HuzE-CnBkDnC","25HmpJDiE","25HutJeyBgBa4CbuCCgBX","25HmpJMpBTnCEfwBpBiB1BcTJ7BMTkBC-BqBmBI6ClC-BKwChB0DegDP","k6IvwBvEiFnD4CTiCzD4FzCuB3BiFhCcrEIxDsBpBAvB0BnDQ","6oIg-DvC9EpB1BnBX1CRbRKP0BXwB5DMhDRpETvBVVZH_CEhE_BRlFIxC","q6HzRuBiB8CyDqCkCiBY0CcQiD6C4DYsGHcxB0BLoCiCoEegB","8xKjOVb7BhB5BzCvBjBjBvBVJVG_ByB3H9BpCKrDoB9DNxB2BjDOrCVjCqBvDmBvBFvExB3DQ5DHpGwBlEVrCAlCXpDhC3CT3BOpEmC7CRrDI","miI28JhCFlBqBlCIlCoC","66Hu_DY0BFwBqC8BqCuFyB4BiCsBIwB","86Hq4H6DiCMoBL4BOkB4DmBQoBsBSU0BiDmDGqBkCakB2BmBgB","k7HiqBwBGyBhBepC6BtCX1C","-hIn-DxBkBHsBvByBvBDvBS","07HovGQrBqBvB-BzB6Cfe5CiCFiDQgFzC","67HuEcE4DjCyBDeb-BPmEqC","w8H16B0E0BqD4ByByBuBsDaiBgCP0BkDmD8CiDsBUWU0EiByCBgBXuBQUkBOiBwEO0GPsC","w8Hn2KsCiCIWsCiBwBkBDqB_ByBvBYHQ","28H8hK6CiBqHCMJGpBcbyBQ8BCuBY6BPIdJjBaBgBKiC2B0Ba","k9Ht9F0D5EW3DqBnCwBvB8B9EgBlF8EZgDE6DsBWgBaIwCtB0DfsHAwCN0GnDiGXwEIgBL2B5ByDD6FpDoCTgFFgKlC","ikLn9B1BlBtCb3DO9HpCtEE_DlBhUlCvDkBjFjB1GiBhFlB3CM7CXxHmDxP8DhJwD","09Hx_FuBa","ygI9gGnBF3BKHQKY","4iI89DRVnBBnCrBVZ","82IstDjBQ7BhBlBMlBZPKlBBXYlBQnCbJW1CsBhBsCdMrCBnCMxBuBlBKxBsCCkBNMSqBFcKgB","ohIxqEVpBCtBNtBYrCgBvBfNrBAhBlC","0-HouIelBsCC6CrB4BH-CvB4BHYO","k1I1uFRpB9C7CbzBpEzBO5BLN1CbPbnFjCrChC5CD","miIljHITwBtBWpBV7CxB_CM5BN3BU7ELjBClBjBzBAlCbbX7BfF","i_HgwEF2CZ4CF6CqDwC8BewBsB4BEcgByBIkL8FMSG6CuC2BEgBWW","k_Hv2EwFzC2DkBgDyCmEFqBMkBiB8BQ2B8BeyBa6C","k_HgwEWXyBOaFqEpDuDhCwDvBiBlC0BdIV","q_HxnE8BCChD","q_HxnEBgDU-BuBqCUiC","mjI81BUuClByCL0FZY_BQ","6oIriIT_CZFBdd1BtDtBjBtBJrD5B9C","2_HrxImB9JQFe3BuCxCsBHQNHXKzBVpBIX","2_HrxIUNiBAoBEiBYUDuBaWqBYSmBFKhBUH-BPWxBoDmB-BbwBgBmB0B4BAkCqB","8_H7gGsEZ4DK8ClBoBOwBwBeGyFzCqC8CuDc","igIpSoC8Be4CD0BwB4C","6sIt-JZetBS1DQbLZpB7BXdxBNAdYnBJBLsBvBCP1B3EH_BiBI","2gIz8GoCuF8DqD","8gIyvEcmBgCW2CB8DnB-BCuCZ6G6BsHFeNcpBWL4CB8CQqGvB0BMUPQjB4CoC","osI9vElCyBlCH7CGzBsBZ2BpBa","ohIr_GEbapBAzB","4hImuJ8BwC","-hIn-D0C8EoCqCgBwE","-hIn-DwDlB-CkBsBDiBO0C2BkB0C-BgBemByFwC-CqC","giIouJ4BlBwCRqCC4CeyBT0BGaJAzBa_BtB7DmBzCItBDrBlBjC","ujIk4CKqBmBuBGqBOKDuCkB4BA-BaeCWJuCNShBGxDZ","miIljHgBFwBpBwDtBee2BK-CwB","qiIu0JdoB1DYhBc5C0EFqBKwBcqB6B4B6DwCsBSY2B-BgC4B6E-CZ-BU2BE","mgJ_qEsL_BmTrMqCXoFBkBSFyC_D4J5HwNpFoC_C-B3EgCjFmBtFKnBMhE4C7VmHjG2D","yiIi0Ja8CX2CGoCViBGWkCS0DzB-FQeOSwB","m0I29BlBcvBDzBWfFvCUnCTbQlFSvBc","qjIm4CT7BMrB","kjI3kJrBNzCzCHPGhB5C9BH3BabKEaSgB6BqBaiBNMJK_BL5BItBgCCqBWsBFahBiBPQTKlCPnBWpB-CZiBOkCN","m9I23JhBH5C7B9EhCjDBrCVrDJ7DvClCAhCS","stI-1BdAjC1B9BSrCJxC0B","2kIknCKqCeuB_BkCY-BVgEnBqDW8B","ujI63CWUmDM2DoCqBCmBP","2jI-5GwBlBU9BUTqDHoDQ-EhBwB1D","g1I86F3CGhCiBRkB1BmBjDA3DgBjBHjCI","wvIsxCzCyBTDlBxBrCnBzBS5BBpBe","-kIhnC2EsFasDoBwCgCUbsG3C2ELG","-kIhnCgCjFnBvCsBvCBhDWb-Bd","6lIv4EOlBmBJyChCqCsB8C3BiBMmDPoDKoDJoCMgBT4BIcPqCc-CRSewCsB","mmIstKjC4CBciBmCsBFaSCQTce-BiDvCuBPkBjBuDX","ymI72CiDa","osIh-GhFmK","2vI0jE1BtCjC5BnCjBpCF","goIwzEYmBLwCayBJ8CY2Dd4CWmBDOVOOWHkDOiBBkB-B0D2CkD","uzI-jCLc3CgD7CU7CP3BaXC","u7IzCZP9BAjCP_CoBjDDdYJcAaWsBHUzBEtBkBvBQpCB","8tI35HdDxBjBZnDlB5BRpC","6oIriIgBDmBzB2CvBiBGSLcKUHgCqBc0BcQ","k1I1uFrD2C3IuD","-sIwtHRvD1BpCT3ChBlB","ipIxnJgBYqCZwB0ByB0DDSpBkBB8BKasBqB","-pIyDC8B0BQYUKsBgBMYaG4BWSKaUO","8qIlwB-C7BsDNgDIyGuB","-rIimIfkCCc","2zI0zI1BHhD1BvDQ","2tIohI1BkCHyB","quIl7HgBgH6BkGnByDzB4HjCwE","02I03GHnBhBnCxC9DrCrCRhBdtF3B1ChBlDBrBc_BT_BAzB","wsIkqH8CI","4sI7_GkChBqBoByBcmBA2EkC2BA","owIwyK5BvBJtBhBpBDjB","mtIkrI7BuHrBkCe2DyDsDY6B","qtI-1BMOGgCUcwEmE-Bc","usJqgBrCYvCsClBQhBkBzCBxBoB5BIzBWpBuBNoBGSmBiBtCCbOT2BzBkBCiBjCuBZElCTlCgB9BgCnBqC","2tIsoCKGAkBQgBaQGyBW0BiBsB","4tI8wFqBqB","0yJh7I7FkMzBmCxDwDhZ2O","yuI2oGaBavBiBBmDcqDjBanDkCpCcSkBJDXaFQSeG4CNB5BWnC","g0IylFhD4BnBZhBBfkBCsCsBiBW-BbcAmC","-uIsqHoCe","ivIz6HiCJgBGkD8BoCnBgCK","mvIgzFmCpCVc","wvIsxCTiBZQH0BcsBOmCHgBMc","oxI4vCRkBlBQ","kiJswDCsCToCjIkKlD8C7BC3BqB9CI","owIngEamCD6De0EP6BrB4BFwB","-vIqiJsBO0BkBiBAeWsBC4BgB8B4BwBK4B8BwHCLX","-vI5vDiC6DpBgCcY4CkE8CiC4CgDFiC","qwIklEJvB","qvJwnEvBV5GhCvNiDnDZnExC9BR","iwIhuLgBmCd-BN6BVapE4CZiBDuBYoD9B4DSUqE8B2ByB2BkGnBgDMMoCQemB-BkEa4C4BgDCuC","g8IsoJpCS3BJrBIPNnBIdHfYvCI","uwIsyK-EoFmB-BoBYOsB0BzBevC","uwI6kEsBcmC6EUmDB2D","m4IgxKlCjB9DQbWT2B","2wIg0FcwB8BKeiBFyBauC","4wIoyF2DL2DtC4DS-FhD2DK8CL4HuBiBJ2BzB6BF","ixIq_J-DzEsBMwBToCY","q2ImzExBSG2CfmCO8CnByCJmCvByBBoB","24IosCrCaZNNEpBgBbwBzBQ","uvJ1wGnU5KtB9BfvEnB_ClG1I","0nJy5G5CkH1BqBdgCzBuBb-CpBuBVGnCTlCKlCgBtCJ7BhCjBR","2xIs8CAoD8ByDUsE6CyEqEsC","0rJw4CxCFhBrBjBRbCbavCfZApHqC_FoC5CwB","g9I6wHX9BdP3DYzCT5BC","mzI0kCkB9BFlCYnBVxB","o3IwuILOAwB_BapBsB","o0IijKQiBK2DiCkJcyBoCcHeQkBIoC","y0I_CAlBRlBYnCoCzE","o9I4iF_BXHMrBKPcRAfe9CC","20I6gH4EnE","m9Ig4J8CqBwCEEWTqB4B4BHoBxFwC1BdVCRQVgCNO1CEzByBVI","o8Iu6F5BO9BATkBhBStBZLb","i1I5hGWAWPa7B","k1I1uFBmCQ6BiByByBWuC2C4BAyBU","mjJj8FjE8C9CgEjBQvBiCpBWhDqD","q1I7eyCiB6EIyCtB0DFwC7B6G1B4ES4Ff-BB-DY6DFoEU8CRiDA8BciCJyC5B8CbsCDsBhBsDpBoHnEmDUcXSrBmBIiBH2CrB6BtB","w1IzQOmCmByBFmBeQgByB6C8BsBwBGcfqDTBNR","k2I80GKhBYR2BlDqBQ0B_BWASO0CDoB3BuBFYhB6BAmBRkBnBuBHSVcJGVuCWmBBoC-B","m2IhmEwCpDQ1C","o2I7lHyDZmBMqCXqC_B","02I2uIwG2B","o3IlkGU_BDxCUlCJRGdYrCYPG5BmBJ","mhJ5nG1CkBdAjBuB1BCXa3CG","84I3uBYSYAoBpBNvDoBjDSzFF1FRnD","guJy9GvD7BxB9BrBLdCTO5ByDTQ_GhBtBS7Bb","s5Iz5JP2B6Ba","s5Iz5JrBzBjDDVRXfFvBxDRQ5CWa2BYsDM2C0CqB8C","25Ip_F8BoBwCP0DW4FHkFyCioBoE","26Ij3JXnD","m6I0oJuBHkBegBGiFYkBF","q6Iu7JOSFsCMmBNoBKmB","q6Iw0KiDkBgET2B2B2CoBSsB","06I5wBmDEoLvCkFPqChB","kiM5gIJP_GSlBNnDGfP7CEOnBjE5FtHrFzClBpGH9G1CxEUhCVvDFhI5D7FtBxDOrCDvBLvC1B5CYdDUhIB_CVpCQjD1DhCpF7DzDtBvC1BZfvH_D","k7IsuDkCKsC6BsBHiBM","m7Ii2HUmBiC-BEURgBIYmDOqBU","o7I2BuCPoDS4D7B6C0B6BF8BkC","s7IvCAwGiB8CiCsCBiDYwB","8qJkkCWajCHzByBpBOdRlBEHQRBpBaR4BdEVUhCZPEpBaRiB","mqJmlJSfP1BpEjF1BdnB9Bd5CVVhBU3BKXqBhC-BCiB","67IjD0BI2BgB4BAiBWyBGMceHORaEyBlC8BpB6DIgCYEXMFQI8CF0BSsBFWNoDwCqBPaE4BwCQ6BqC8BgCC","87I7qEK8BJoDSkD2C4FyB6ELkFG0CsCwHqBiJ","6iLsmF9C-ChB4BfoDTavCgBlD2CzCBvBMvB2BnCU3DwD5CuB7BmChCFxCiBjBBrDrBlFV7DhB1FYtBH_BSjFOxCe5CF5CQdJpBvBLlD","8-Iz-CS8B4BeM8BxCoBvBgCduC_BkCd-DKyDiBgBImBcwBD0C","kiJ79F0CoEiCsLCqCP0BXiB_FgCxBmBhBwBZgFiB2Ca4GN0CtB6D","s8Ij5J-GlD","y8I_xE2CD4BWegBIuBrCuD","w8J4lEkBWOerB-BI6CnBkEAwCxDoC7F8B5EBvF2B1DCdK5F0FN8COyD","i7J6-ERTpBB5EoCjEsB3EG1IsCjFS","i-I3uESzB8BvB","y-I9tEmBwBkB8CWUyD8BqEgBuGwDmBkBkBmCkC0BaCOS","sqKmWThB5BExExCxDpDpH1DtB7BtBSxCsCtDGxBmBxD2B3BIpEHxBjB3DZ","wlJ-7FSJRVLzBzBnDnBLbdDhDhC7C","sxJhiE7CwC_C0B9F8BnBBjBSdF1CgB","0tJ80BbKdDVsBdgBVBEQTYTEHQpBI1BiC1BhBnBnCrBrBjBD","s-Jg6BZbnElCnC9BxCdtBnBZAtBW3BDH6BXGXZMnBRjBjBhBnBNlBM9B-CrBMtBNlCsB_BDPMHiB","6gJzwDkETsCI2CLwBhBaAqBfyE5BmDlC","u2JspDmC4BuB4CUmDEgEScAmB9ExClEExD1B5CA5BfnDFjChB1DV","mhJ5nGgBYEuCkB-BI-BRoBUmD","owJ5vGdiBlBKhDP_BQlBW3DqErBKxBqB","gkJySzC_D","giJswDA1BwBzDXxFOZ4BRI7CoBfMtBYbSrCgClD","wiJ-lDUtB2BV","6zJlmK9B8C1B4BrC0BrBKdUxBiCpBQpBNlCcfBZPAI","gkJgPQVG7BSVeNiBCsCjB","qkJ6PPcQwDQqBwB8BkBiF4BgCwCYU4B","skJmpJMpCaZwBV6CFkEasHXcSoB0C4ByBYoC2DsB","ylJ2iKQXDVJEbVBX","2kJ0pJSyCe4BSOmBCGwBwBKcU","8kJikHuBS4CP8C5CBjBuB7C","spJ0sFP9CU7BOBIRdnCKjCFjBZdL_B7C7DF7B","umJuX8E-BkBoBwC2BwBbuBEkBS0DfoBd8DvBKPBV","ghKrpF9HXrID3DvBnGC","gnJrtFSxBsBtB0GrCsCnCgH3E","onJlhDoJjDmFY2BBmGzC2BA8DoB4BD6IzDuBZyE3E","ynJr5E4CYoBkBmD2BoBkBwCwD","ogKtnCzC8EtBuB5D6C5DmF_CuCPoBFgEXsCXuBpBuBVmCjCoBXmBKyB-BgCkBqDgC-CQuBDalB8BKqCPgCKmBf-BCgCXyDK6BkBsBH8CW0C5BsD7BgCVkDK2BNsBG0BzB4B1BiF","g6Jq4DyBJnBsC3B4B7BiFlDmCrLiL","sqJklJhBBTeN0B","0rJw4CedkBtC0BhBUxBkBhB4B1D0EpDsCzEqDvBMvBnBvDDtBiBrBDlB0BrB","4rJ4fuCHWPYvB6CnBiCoB6CiBaYoB4CHaKgBkDgF","4rJ00DW_CLtCMLQlCWHyBMqEXgDtC","snKgiDvBV1BL9B1BTFjBMxBwBnCGTLR7BhBhB7BzD3BzBXlBxBlBpDQxDJtBiBN0B","isJugBmCoFkCawDuCiD6DyBkB4CKFVWvCC3B6BlB0ET2CMkEA-CkBUYYByBuBoCWyC6D","msJ0fKDAjBZ_DsBxCWjHOLkBHYnB-BhBGP","ssJ7RqCkBwBJMJIvB","y2JwpDnBCxBb9E_F9BtBVzBJtCEpCWpB","wvJw8FxBUTRS5Mb_B","8tJxRiBzB","muJ80CLrBJrFgB_EA1BVpBnCnBxB3CP1DfVhCEjB_B1BbnBvC7BxBtHN1CqBXeZ4CE8CdyEVgB-B8C6BmBGuCiBOOuBkDnBgB6BcIaiBkF6BgDoC2BKY2BwBqBOoCeoBWMwBLWQSecEqBuBqBGY8CwB8BkBoCYsDEyC","muJzlCkCjESvCPnBhCvBCrB2DlEiDxB2BpEQJwDHwBdmCT8C5C6BzC","8xJi_FTpBdP5BnC","2uJg7FYmBiC6BQqBHkBnC6BTqBa4BGqCwBYgB6CyBTuCmD2CKuCTqEtD","owJ-4FTqD","g_Jj9KvDB3DjDjBKhCVOpBfVLXOlBArBgB7BIrDX7BCxBgDhEAjBd_COjBDNuDlDuClBaCxBnD5HvFPZJ3B7BfNpBbdFhB","o-JwmGLchD2BjBEPchBGlBajBDXMjBZtDQJJ","mwJ2qGFfKnB","kyJhvG7BX","qwJniEmG2BaDmCxB-BDgBUMkB8EK0J3BsBf0BvC","swJriEuCvDoBTYEiBgBqC-D","uwJx0BSL-BAgJ2B2DuCkCMuCHuFxByW5KqCPuEmB","2wJyuEkCiB0BvBmDvBsC5BUlC0BjB","61JilFPNlBA1CxCPA","qxJkwJbgEMkBaU8BIqC-CqBGKRArC3BRZV1C1E","0qKulBf5BxCPVVLrBWxDHX9BN9BOdN1D5Db3BRATgBTzBhBTFtBdXZxB5DnCxCpC","o7Jt6FRGXTLrBGXXbDXlCxBVbTtCR5ERjBtBpBKzBf1C","oyJ6wEgBYHc0BOgCsBqB4BsBQ","6yJ_uGoBU2CKmDcuEmCSCsBhBOA8BU2B4B-DG2BmBS0BgD4D6CsEUwBqGqE","ozJ3hEHZ2D3D6BpB0F9ByDzB","6zJlmKecgCIiBd0BGkB4B4DuC2BoCmBQeCsClB2CQ","6zJlmKsBlBYlB0B1Cc5CmBzBc3DJzBkClGSXkCjB","60JqsFyBRkFG","s1Jt3DG9BuC1C2CjCWnB","s1Jt3D2BE0BqCmDasBgCgDsB","w1Jp9DgBuCgC4CJgCmB4DKgCkBW0EwBuDmDD0DemBGeX8Ce2DP0DM8CZ2DlBoCvBsBKyCPiFYsFpByDmCgE6DqJHmCayBD0BYmFkB0BBiCqBkCO6BBwBZ8BRgDCegB8BAwC","22Jq2GwEmCkCOQDkBxCuDb","-2J6J2EzB0B_B8Dd0BEwC-B0CMwByBiCUwBF","m4JthEgBiB6DA","q4JkpDuEb4BxByDjC8B9BwBZCN","04J83LkCO-B3ByBD","m5JigFrC2DPyBK2DwCkD","6wKmyEjCWZ4BxBKXgDbsBbUpBS7CRnDAlCS5CmDjEsC","y5Jk0EY4FFyCgB4B","k9J-9ElBlB1BZAY","i7J2oD-CqByDqC0CeiDGoDc8CLsCc-CRuBToHrE0BjC8G0DoDgDmDcqCiC","m7J0-EEgC4B0EuEmFsBcwCaeWiBuBe8C6BqBIsBN6C2D-DOyBRsC","4-Jk6BCd9BjENzElBnC","2lK-0EtBDlDsB1BVTZpCZbKJN","y7JksFsBnBqDboC7B-CAsCN","6iKkELwBZeAebUDadyB5BqBdGlB2B","4oK6-DLpBbRdtBxDDpD_B9D1B","87Jo4DW4B","o8Jq3D8B1CmCViB7CmDvDMrCB1EazF","2gK65DpEjB","y8J65DZ4Fe0FXkBuB6C","ozKy3DlC6BvDUpB0B9C6BhH4B1E-CfwB","y8J43DoChB","i9J2WoBrBS5B0BTelBiBAmChBiC_BqBpC6CxC","m9JqjGDcmBqC","q9J-oEmGgEwHqBmBO0C-BiE0BsBE","09Jo2LqGAsBSsByBuDmB8E5B0DhC2BPgDBmCZsB4BQG8FhBuCW2CXuCSmBWmBmCgBOiCLWzBeBYb2BBoB1B6BhBMZ","wnK-gE7BiBpBGnE-CnCiC","g-Jn6FPoCmBgD2EyI","o-JwmGQsC-BkDFqB","2-Jo6BWJsB_BsBZUrBoDgBqBbwGJoBWcmB","ohKtjCpBNnBO","ylKwhDY5DiC7DGtGYnCT_ErC7GrC9C9D1DRdTxD","g_Jj9KoBjBBtBkDrCgB5BgCVuCGiC1B2BFYZ-BLoBdgCN6EIqCJoDnC","k_J8vF-H1EqD5CiBrB","y_JsvGL0CEkD","0_J2xFiBwCTgJ","-gKq9FpB8CdgBtBYJcMqCmC-EEuF","-gK_sCiEbcViDlB2BpBgBKH-BK4BiBI","yhKg1GGvC","uiK_vBafiDxBaCWc","goK_TtE-DN0BEmEbelBiCA0BP4BYyCGmEesC","gyKlOzBcNoDrBeRevBM3BkCb4BtBNduCtDqEJkBdU","sjKtsFUqBByBsFiQPmBhBK","sjKtsF0F3DgDX-G9D0B7C2Cd","-kKi1D-B5B0BJsD8ByEiBwEuCSU","mlKshDYDkDoB8ERYP0BjC8I_DyCpDZHPTC7C","0mKkjBbqBDkBoCwC","4oKp7EzBoB","mnKioBLeG-BqBoF8EmF","qnKx_J6BA2CmB0BjBsBGcNsBIuBcwEdyBKyBiCiBP-BGUgBuBQyDkCqC8DYFiBnBeF8BiB0DtB2BhB","wnK-gEYuCR4COyCsBmEasB","wnK-gEGRgBRgCwBsBJwBvBwCxByB3ByDlB","6pKt2EnCtB","2nK6nF0BP2BA2CrBqDDuFvBeCqBgB","4uK1lEpDlHrBnBVvCI3B7BzF","ixL6lBXnBfP_BMvDwB1BGlD3BxI_BxBEtC_CjD5BvECnBrB5BJlBtBzCPhCpCIvC","8oK7-GkEtBiDE4DrB2EL0I_CoFT6CViCIyF1C","usKqrC7BKzBsB","-pKmVwBpBU7B2D5BeC","kqKo6EQQFeW6BkBoBIsB-BmBiBkBoBKoBgCFiB","i_K2jBTpBhCjCFXQ_BVzBZBzDzCrKbrCtBRb","0sK81EH3B9B1DDlC","6-K0lBpFvC_BJTGPgB1Bc1CGD4CLSnBM5CdnCtCVF","82KgjB9BZtCF3Bb9DdpCsF","oxK_qMtCJhBnBInBP7BKTNVSNBPLXbVAbZ1B","ssKmrCJhBDrE4DjJOtGgCzD0BHG7CgBhCErDPdIbRvBCXiCBerB6BwB2CeWAObIE","sjLm1CLpD0BjDf5CF7BlCUnCgCDasBuCLuBTS7BIfgB7C8BpDR5CnCjCV5EzG","utKm4LQOI4BUemBKiBaqCOYeQLmBgBwCQ8C3BJrBYzBWhE","4uK1lEqGqHyEgGgDwCQ8B","4uK1lEuBjC","4uKo_FkBUmEEyBS","8wKmyEsDG","8xKjOgBU8CLkDiB8BP8BQ6Cf4BA2Ef2EU6BJ","gyKsRyBLyCOwCLmCYmCCgCwD4D2EU2BD0CMiBmBY2CWiCwBmCY2ByBoBiC","iyK5NmC8CF2DtCsDFYaaVQvCMGqBpC8FO6CNwBKW0BWackB8DyB2BmBoCYQKgC6B6BKY","q0K0sDB0BwBiJZ0DmBiFH4B_BkEA0CjBkBlBwCuBoG","2zKwyBUDmBesBmEVuLKiB6BkDsByEI4EYiE","k9K_zDdIlEmDhCiBbmBnBM","8zK21GDpFTrDiD5CW7CLpC7BvCQ3B","o2KsgG_BV","o0K9G8CoCkCsCuDcgB0C-BkCiEQqBgBoBTqBB","s0KsyEfkDlCsD1BqBH4BI0CmBoEuBqCjB8De4BJuC6ByCKgBL6D-B-D0BgBgByBT8DNUrBYJU","g5Km1CHoBmBiCC4BxCyInB4B1BmEBiE","u0K61G-BB8BesCP","mqLszDAkBZ4BhCyB1BK1CJtBQ9BC9BgCbNpBUxCNhEa","80KotBkB3BaNqFgB","w1K8rBiBRuBIUJuDYoBzCDbQJ","01Kk4D0E5CW7BqCtBgBpCZ9DzCnC","o2KwgG0C8BwIoC8DAgDRyD0B8EgBwF8CuCE","o3K14FyCrB","03K_2FWN0CN","wlLwmIlCB1CnBXExBd7CLxBStBmBN6B","qgLurCb5B9C1C5BK1BzGdnCO7BDnCMxBV9B","k4KykKFbMJwBoBcPGb","k4K82BKXoBNqCqBoBtB0BVqEjDYBmBQkBJ-BrCkBJgCtBanBMvBNtD","w-K2rF2B7BMtBiCxBSdRb5DhDpBRjFuC","y6K2mCjCW","-6K73FDhBfjB","k5LluGxDqC5COzBkBrEyBjFqDvIwEvC4BtB4DrBsB","69Ky4C5BG7BXCa","u6Kk2GgEL4C5BgDE-F5D0BR-BDoBvBqBR2CXmDEmC7CyCxBSX","-6K73FsIqIsBiC4CasGwG4CqC0CcgFc8H2GgFMkCQsEA","k7K28LoDEgEd8BQ0FBuCdYpC","6qLq3ChEcpChBzERpBVPKRuB_BS","6hMgnGrBlBxB3C5BHjBrBvBG_BvB9CRtCCpDtC7BP_DI5GpBlDsChDwBR6B","q8KshGSsED8BvBwBJkBUuEDoCkBiF","u8K21GqBqCyBoB2CsBWiBHqBlC6ClBsD","u8K2qHA6BpB6CB0BiBqC2D0FqBY6CEsGpCoBFQMCyBxCuEvByBF2BKS8BWeoB6CwBqDADwCa8CvB2CUmB6CsCGeJoC","2kM-_GPZZFvEW9D7BlBMVWX-BnCBvCShCA_CiC5BYlEzB3BD7DUhBW7BgDpDiE","i_KmjH1DmFGyBmBe","yrMx6EhE-FXkCRKhB2BjF2D1EkF_EuBrBeVuB1BctCUZmBdgDhC8BxBwClBW1CKtF4D1CezBE","k9K_zD0B-CO6FsB-BewCkGyHkCyDO4BD2GKgC","m9KklBDgBWeSBgBtBD_B","s9Ks3CuCsCiB8BiD4BgBEaJ2CzB","09KimEiBKgFE","-iL87L3DhDrBpD","6hLyqCQ3CRtDnB1EAzGYnDAxCxE_FPnB4B_E","y-KulB2BwB8CWqDB4BNgBIkBX6BcyFzBqBCoBOwBuB-BCgDmBsBC0C0BuEI","4-K2xCgBae6BiCkB8BnBqBFmBdyCVmB7DFhDUpCyCpC8CTsBb2DnDenBGxBjBvDqFlFV7DG1BUlBiBhB0BLkBrBsCZkCnB","4-KkjBqClC6BnD","g_K8nDSTuCVqB5C0D7E0BpD4BxB","sgLwjFuC6B","i1L9aAvBNbhCVjB_CjDvD1CZ1F9C1CPrCrC","6hL8hGK2C","iiL4iGanFY5CYdJ9BU1CkBNkBjB","uiL4kGL_B","-iLgqCQO-CcqBBsBf2B7BqBJwBpBmBN","gkL0nFYoDH4DUuDkBSUkBQB-BtBUhCkC7BGb7BzBT3B5C5CxBJlBU","gkLunFfRA3BkChCEjCgBVG1BoC3CLxC9BzBY_CdhCEtB","ikLn8B1B2DOwCjB2BEgCS6DAsC2ByDewEa2J4B0DsD2De-BAmBLamBuBY2EwEmKM-BYiBUuCXqCeuC","olL79BlB0B","okLh_BXG_BVZWAYUoBmBqBuCegBhBI9BblBhBH","iuLgzDK6BHiBtBiB1B0EvC2DjBwCnByBtBkBhBiCD8BWqDN-CgBoB","olL79BuCU0DVcSmCO6Gd4EYYDgBZe1BeP6DNyBb0EZgCkC2DgBmBa-CLmBI6CsDmHwC8H7BgBE6BuBuElDiCM2BF","sqLnxCEkE_B4KZkCtCsC","8jM9jBxDWbYXBfXzBAjCfTzBzBHrBXd7BhDfXjC5IpIGlDrDxD","ylLq9CYqCqCKiDsC","imL-wE8BrBYjBQrBB_BKb6BrBqBDoDhCoBnCAfhBlCR_JpBvE","yoLokG7BB","sqLnxC8C7BiGnD8FrCwFrD6EzDqDhE8CjC0DlFsCzC8EvGgC1B2CtD","usLiwDnBvDA7Bc9DE7BV9DCnCX9BH_F","6rLy3HiBHkBO8BPwEhDQTkCauCvBoGtC","ksL2jHYaN8CTaJqBvBiBMW0DYiBQ8BTmB0BXcaiBmBSeP8CSPyCIqB","osLwzD2CX","8tL8vGA5B1B5DM_D","0sLiwGkB7B","6sLgmGR0EasBWmC","2uL9E6CfqBAkEgDkD8CqGMmBOuBuDqCmC2C-DHyCQmDd4BBgB4CFkD8B4BPwBIiFqCgBY","kiM5gInCgClD8F_B6BTiBvCiChCoElEwEV2BGc","6wL1oHmBH6CE","khN86InHtF9B5C3BTrDrC5ChB9EDlFtBNXQnBvBjDlE3EtD5Cf1BxBUpDiDzBU9BHvCkC","0yLowIqB0BA2BSgBeOyBEBU","8zLqLsCqFSwDeiCoCwIyEgHsGmF","8zLqL6F7D0CvC6DpEBJ","60L5oHmBKmCb6EbsBO0BLsDEwBTqFlB","60L5oHSuCFyDzB6EEWyB2GoD8FUyC","-0Ljb4BCwD3B-CQkBJsBlDkDfkBjCmB1ERtCkBjBQvBXbE5BpB3CT3FT7CvC7E","g5L-0IDWjCO","g3L60INyBOwCYiB4BQ","23Lw1IYnBInCeR2BpDqD5C8B9DoBtBChElBnCE7DY3DlCtDH_DW5C2C1DIjEgBlBoCZpB3CAlB","w4Lq1IsClByDV4C3B6CTiDrB-DF0Bd","i5LxtG0BsCwBa2BuC4DsBkCHwBToCU8CuB","k5LluGyEzG4DpEuEpBiGlBuEvB","i7LsoGgDL2DYiDhB-BQgBJ-CxC","4hN6kIxB_CHjBW1CJrBbVlEjBvHYrER7BdjCA5B7BlCtB3BpChCdlElBvBpB","6_L2_IrBuCI0BYK2CpBWEIOJkB5BsCPyBE-EcgCiFL4E0C2BKgDtB8BN2BvB","igMC0BpD6C1BoBxBiBP0CnGwFjFoBNYX","6lM46JrCIrB4B","2jMlgIjBFNN","8iMsrBiCP","sjMmrBqBuCmBNMfLbtCL","wkMzgD6Dc4DtByD_CuBP2BI6D6BkBF0BnBcA6HkCgDoB0DMeQ8CwDoB8E0B-B8CiBoDwCwBYqHkBgDLwCU","ssM48GtBc9DGxB6BNILF","-kM8qBuBsB","slMsoB6D_BsDxCWjC-BvDe3D0Cb6C5BoCZmBE","ulM4jGUgBEsD","sqMrlGhDkD","k0MiwJpBjErCxCtB5ClBV7CH_BzC","mqMsiJ-DjBiCxBkCdoI5BiBN0BxB8CVYIaiB4BY6BkCYGwBRQEc6C","u4M1kGrD2BlCGtDPvCjCrBVlBY","yrMx6E0BY2CR","-2Ms6GzE6BhGW","6sMuuIkDhB-CzBmDPiC5BmDpB8B_BmCTwEjCsCR","8sM8hKDV0CpBoCEwDtBkE9CRrD0BtCXRUzBPHJnBTV3E1B","y4M8WFlCkB3DArB5B9C3B3ET9CPjG7B9FA5BmBxET_DtB5CpBjBZFlBhF1B1DItB","gvMtTelC","kvMmmGiCrBejCyBjBgCpCiHTwCsBaCkCpBmFdwCjCuBXqBHwBMoDB8GpC","o5Mr5D5C9GXxExCnJ_B1FbnBLpF","u4M1kGhBiChE8FHwC1D4JX6CNgDEoGKgDcwCMyE","8vMr6EoFR6EEQJQQuEoBqClB0DV2Cd","0xMzU8D7FiBRwCNiDEuBPUG0BX8EO0C-B0GoCsCN8BrB2BGsCdiCAgBpBgBZuChB6D5DoBZDvC0BnCqCBsCyEkBkFckCRkDa0FqB-BsCyB6B0CWuCHwBUS6B6DiBqE2CkFAuB","oyMuoGe1B","ssOqiHvBJhEM3IL_G1C3KlBpDDZGTeXK7DH1BTRdvDf_Bb9BJjBfbDzBcrCU","45MyoKAmCTkDZYlB0CrDuE","o5Mr5DqD_D8DxFqCzCuBzD2ExFkC4BUqDqCwEsD0C","4oN6gJ1BelBsBLAX6C3C0CBcRMlBwCSgCFO1BgBJarBqBRExBRxBG","45MiXoBLaIekB6CkCsBKqBckBI0BTcpBwBTYZ8BD2DrC8BzCuBQqBF2B0BY5BcPoDA6ErBiF9BwGrDwCCgDjB0G_DgBD","g6M41JiDB0COyCFkBW6B2C2BiB2CEsDcwFSccEgBLqBf2BGgBqBCsB0CyBCqBmByBC6BR","m6M4xKPZExBerCEhBNdSbO7C","o-MtcMxBOPBzCgCxCLrBU_BPxBmC3BuCpBsBrCiCbqCrCUjCUdwBhBF7CInBwBtC","-4Ns6H_EwB7BgBpDjBfInDyFjBWlCE7BiB","iqNxJ-BnCkD_BiCpEgG3EgBnCAxB","srNq6I4BJuCjBmBDiC7BgDtEmBjB8BXcf","0rNuboD2CgDwBwB6CUOUAkBrBUF0BmB2Ec6Ba8D2D4DM8DwBqDD2BM","uvN_7BwBLmF_DgC_BuB5CqErCyClDa_C0CzB","45NyvIO3CvBvBDXS5FFT7B3BGlBqBlBMlBb5BSfKzB","y8Nq6HlBKvBTdM","45NyvIWOc6BoBe4BQkCDKgBH8BzBkC0BScWKayBmBoDiBUsBRoEmB4CEkBUa2BIoBiDaiBYCmBgB","y8Nq6H0C0B-BJiEiBwDZ8CA0CqBwCiC-CGkBUuBGyCD6BVyCHyBnBkHIoDHwBc4BmDOuBAsB","ssOqiHjBkF5HoKNcCuB7BsBzDwEfO","48N6wIcN2BnCuE9DgD5DkElD0BBiCY-BkBqEyD","muOmsJrBsBRsBF4BeoCNUqBkDlBiCZSIkCXuBjCONwBnCkBESRkBlBNjBqBzBJpBQjBebJvByB","knO0yBpDczBiBF-CpBsE","kwO6-BpCHNVHnCvDzDrG1MTlD","g3O3anBO_C6B7CQ5BYpC4CvCgBhD8B","moOpS0CiB8CFoFGoDkBuBoBe6BB2EU6BgBYmF-B","moO23IQFYSkCiF2BkCQqEwBqEwBqC","2pO8sCceyBBUgBwBEcesExBYXgBlCuCtDFjBYhC","owO8_BTSHwCdiBDuBTqBjCoCrCiBDMWsBBiB","ssOqiHMHgB9CcHiDrC6FtBqCpEwD_D8B_C","muOmsJcA-BrCcHiDRqBIuBV0CIuBc8DSiGkC2BA-BUuEAoBKkE-CWc8EwCOUeKKU-BQ4CNqCY-BPUlB","2vQkiFpFsBhClBPEXNjBDjCoBlCQNQXApBYhEtBrBQ1BVPGhByCtEuCVmBtCmB3CwCnBNtBWboB9CuCxDajBSPYvCiBrDIXLjCYRRTAlBmBrBO3BwB1D8B","oyO7nB9BX3BG","gvOiqByCkBwDUkDwCsCSmDoD8EQsCLiBSa4B","owO8_ByCuBiCASKoB4ByBqB","s2O8GlBuChB4EzBuDd0DxC-FD4BOwBFgD2BiC3BwDC8CMuBC6DJqBIoBPyCjBmDHkECUyC6D","s2O8G6CDuESkF3B","o4O2kCuBpCuBrBCRwBjBsChBgBpBUHWIWlBcNSrBuBdU9C","64Om6BcLiCDoBUwCxByBNuBtBmBV8BD","69OmsGJDOPoBmB","ijPksGNQCkDqB0BU4B","0kPkzGIG2CnBSC4BakC-BeC4E5CuCkB4CWgD-ByDpB2EMmByBSGsBoC0CauBAgEbyDE4ClByBGmCP8EsBUsBiDc","qvP8-GzEvBvC3C5BzE1BlCBV","ylPi2B0BLSzCcvBgEzE-DpB","m_Q89G_CMhCRfMZoBjCqBpC2EpCgB5E-C3HiJzH6DvGoHjDiClD-C9CmBRS","0uPgmGWsBF8B","kvP2_HcfRhBMhBbtFExEU5BFtChBzCDvCM5FUvE","0wQglIWLsCjDkD9BvKtIvB1DlBdjBlCNhCnI1F_D_Df1BlCjB9B9B3C1BpDapBB","mgQw0GKMCCrCpCTVVF3BSZDxChClCf7BzBhDtB","26P0lG9BN9BUzBsCvEoC","8wPqyGKvBLjCEjE","8yPgtI8CsDsC-BwEoCgCD","izPytIIuEmB8CVeEiCkBTafoB1E","g0P23IvBuCwBgDB0B","ykR06FhBULUJ6CPWdPzCS7CgC5BILJhCArDxBhDYvDE7B2Bb0DRWpBOVsB3EP1BKlCtB5BMhBnBlCL","26P0lGSnCBnCkC5C4C7BMXiBPyB3CiBVoB5BMhBH7B8BnC0BvDgD3DqDhDOzBB1C","qhQsrEmBsBgCcmCH8BS2BDkEjByBRGNiBe8CS","6hQ8zIoBPmB3BeNgF9EqD1CKZHXiChByBvB","-hQw7FgCIgCvB0DpB","yiQ40GiDzGaXVvCmB7B","gmQk5KJjCtBpCFd","klQu3IYwDUsBWAciBuBcCQaMEWSCiBoBDciBoBeOaLgCOgCmB4BdgBK","2lQksHmB5BpBtBP3CgCzDK1CFlCxB_DIJ","2oQ6xJmBvBmBA-BXgBhBqBFgBlBSOiCZkBlBWH0CxD","yrQ85GgDqBkCsEmDwBgBc-B6Dc2DiDuFY-B","2vQkiFuBfyBN","owQgrKqC9B8F7BqBXsCIkGRSMAUfgBrBsD","k0QwtE1CV","2xQg8HmF3C-BzCwBjB","g5Q4kFlBnBxBF1CjBbvB","2yQ2gFFhBQPJnB4CzBkB_B0BxB","g5Q4kFHcKUAuBiEtB","s7QqhFdqCtBkB","-5Qo6HEwDgBsCD0B","27QkxHZiBQoBFSPGTwGI-CUqBIgC","m8Q0wHqCzDwCjDhBfX9BE_BQjB","-_Qm7G4DB0BzB","kjRqhIcSZyDiBkCmBSKYmCgBsC2D","wrR4tG7BgE_BiDcG4CboCmBwBiC","gyR2oI5BU","-1RwgIwBtExB3JGzCelC","u3R66HuC4BPwEcsDFqC","-pS-sJdYLfOtBF7BOlBDpCW3BIhC","4_S09KdAVTVEXvB5BffcRFtCkBtBIjCV","22SykK7C1D","20SiqKqBnBS1BULL5B","5lIvgHKGDadONNQjBWE","xqFn3BjBhBtBGhD2BNWEiBYWoDegBDiBdSfAjBVf","lag_G4CtC2E7BkBhBQvCJlDyBjDiBd4BZiBFiBSSwBOgFFuDzC-DN0H3BqCdkElBgDfRGpBLPzBZzBANHMnBPrBQZZdQPNlBuBhCXfGnBfRAb5BG9BJ","-wGxxJWPVDAU","ytI-yFL1BoBpCYH0BcgB2CRwB1CHfR","01InQWPLdjBblBBPgBMckCQ","w2J2pDAkBSYcKgBJOtBLZ3BHXU","25Ji2DCiCqB4B8BO-BhBIfFtBxB5B1BRbGjBuB"]},"urban":{"urban":["73I-yKcqErBItBXOjBoBjBdNEd","toJ41KgBCOkB_CTkBlBSC","9vJu1KNoBTXnBHapBcG","vvKu1KMkBlCTnCeS7BwBL","91K41KSkB1CQQb","t9Kq7KSeSGbuCHxBnBXNULb","9tDikFYmBBYjBDSqBVBBuBdWxBvBRCfwByBFRwB1BXRSTLXmBtCFMaOAGRuBKAiB0BZCwBNUjBCV0BRbMVPPhDCzEmDrBQAXZE1CsDxCJrBOhDwClC-CRvCrBQZhBO_BcNkBGMlBe0BqBSKVgBIC_BVIAJtBiBRdWpBYDThBfTGLiBAKQqBOkBFkBMOwCkBEDxBWTCTXjBbEEPiBTGjCQGCsBaZJ4CcMMeWHa3B2BtBmBGCcWHdrCU1BgBvBePGlCUMgBRIedoBOU-BO8BNTpBavBQWAoBcD-BnBJhBsBpBcM","xuEi5FmBiBeBNgBjCZDd","vvEk_FamBgBDPmH6BqBQoCJgCSWeAqBWpBmChBBZTfWrBZKdqBOCzBQLJlBSXNnBXNRxB5BErBNlDoBNJS3BiCRObKCRpB1BsBhBZEtBTVMvBSYQBKbgBPQfkCJ2BrBOK","7tEwyG4B2CNeQwC9B0CVDhC4BZTCRgBJalBuBZLdYREnBTVFdSbHjCOL","tkH-xJToBhBALUXDJcHFHVKvCcBaUef0BM","9oGiwHkCOI8B0BBUlBgBYnC8BXFIEV6BlBDPZOVvBrC","jnGi2HkBaBSrBMVYEnC","lpGs6HtDyEDpDyBhBAdkBPGfUG","5tGsgIrBmBJxBjBhBBVWD","r9GgsJMgBqBHIObWVwB7BAcxBH_BoBJ","5nFo1GOgBUMBeoBiB7BmDJ8BdGEMaHDmBiBHUZUW0BG0B1CoBCEZMCEoBOCWkBmG3CeIgBsBkBFYSQPEoBqCDPShCMpBmBjHsCrD0BlDyDpCmBjLoB9GwBjBmBTN5BBtBShFqEDxB-BhCEbmCVHzBYVQIuCxCWEKTeFkCnCmBMQPC0BPUZEGauBoBUbOCCTGUWMmBNHlCMeoBXIQV0BSDQfMWOAIRZNBxBiBNgBgBBxBKTOCAvBVdxBJBvBdFEbalBcOmBFaSHYTAESmBFVYAY-BZUlBtBxDiBrBwBZTdSTElB","r7G4iI6CWEWiBWmCTCMkCdmBQViB1CiC7BT5BKRXfQVNhBELJcjB","t2F91GULgBQPmBGiBNSnBnBPzBOb","l_F5lGZMRhBCfiBM","1jGxlGOiBjBWzDCE7BcYeN0BS","hsGxkGNKXPA8BRI3BxBITKMUbqBJ","5uG_6FeQFuB5BTFlB","nvGr4FCYeNMeUN-DwBAqChBKfLVrBFKNVZHHMRXlBYVjBNwBZFNTgBZGtBOCMT","h9G_4FSYgBXOsBKvBYFNmB8BqBwBdMoBHLLKX2BGUiBIBKTQZFbhBJcRDXrBTqBfGBbiBDCNpBN3BeMlBbEEd5BT0BdKxBqBOMV","jjHrxFlB-BPLOfRjBSlBUM","h8Hr8ElBqBMciBfZmCPOXVzBuBbFiB1BcNQlBOER1B6BE","hvGniEYGBgBlBVlBKkBlBSD","_yG38DEuBXwBPbAdQ5CcRK8B","h1G31DJLgCjCE0B","7sGzrDPaAoBhBOFlCOP","31G9rDHoBPDhBYQZBzB","9zGzrDQsBpBaL3B","l2GrmDpBbgBrBOU","5pGvlDUHKQWyBC0BzBDbVPjBGzBYV","p0Gj-CaAAoBPaJTVDK5B","1vGx8CsBDN-BXiBdhCZDIXYR","5sGhzCXwBfFIfWDET","5tG5sCbTwBpBQ0B","hsGvmCB8BfGbPfsBxBCMjCiBQQbUFQM","x2Jv7CWWdIMOxBAJfQP","39GpiCOqBViBoCiBJYjBIJRROlBxBCRYE","xsHnkCGamBBMROMVaWsBCkBQKPcPGD7Bb5BhCHXOLTC3B","hpGr8BecJehCFUjB","p4G17BtCOFNwBHwBxB","t2Gp9BK8BSHKKHkCTQPRRQdDEjDYXKK","v_Gj-BAc7BmBBiBnB_BGxB","3rGllBoBQpCU5BLlBWBTnBLFRWpBcY8BABUmBGCJUYAnB","52HtjB0BoBBO3BeIZZDLjB","7_GpDfrB2BVII","n5G8UPBRnBiBdMoB","znH0UakBNUfBZVU3CqBkB","z1H4mBFetBSISjBCPXCLiBGDjBaJEMUP","3hH-2BCQaDIK7BCvCsBStBUEKRUCUP","jnHg3BsBoBCWhBlBTDLQpBV","zlGp6DhBwBbMZXLmBpBCjBgBNlBKduBIETYMaXaM4B5B","_tG56DMUFyCSoBLeTJJMBeYQYhBaOByBkBiBEXXlBKVkBAYqCWhCiBKeJO7BEgBYiBHgBWHIyBJcOWJcWZQsBzBJHyBJLPaPBzBoBJAOlBlBEETZEflBVWTXRkBnBPvBqBfHxBgBPLnBKnB_BjBELnCZMDd0CVsBkEeMKLwBCGXYHhBAVSVFzBzBtBvFGPkBacFWZkBDSjBQ0BWEFmBcXUCWrBpB5BMlBHVWZ","1nI57DE2BVBlBaYwBaUNoDLJH1ClBDPRtCFEnBPpBTHVOYfsBQIhBkBDmBUYZSgBKFMO","lmIySzCKiBlB-BNHSNB","9pGp9FuBbmBwBrBeXPDkBZWjBVJlBdFCTkBSQLmBvCcG","n2Gl_FIqBUO6BJM6CrB3BpBSVT","vzGl6FeYHmBRXnBCPLHpBiBhBLV","t1J2vJPBjBrBkCB","xmKyuJ6BaCgBrCanBLmB_B","hxJw4JnBHBXoBnBKc","hjIiiKXYfDkBhC","vzHomKXsBxBRGrBoBXSA","1kJymKL6BbXETvBHEToBGCJ","n4L64JIOXoBNLHtB","95L65JhBTO9CUPkBeNoBhBA","hxJimKaJCe4BKfuBCoCnBHRYXJGdpBnBDTvBJDLQtBmBiBuBHCzB","xkMm1JaiCVPBaXTjBFARkBD","x8IksKqBYiBAMWZQzBRTOxBlBkBhC","vmKypKjBpBmBbeCUiBfkB","h5IwwKBWiBXIWRGBSnBkBJhBUPVXKN","1pJ4yK4BKFe1BW","98JsxKI0BpBGFpBNFRchBZQROUIjB","tlK2wKQFiBUWuB_BNhDuDtBDbkBZKM3CmBQqBJWZKxBPrBQMuBT","_rLysKKPD1B0BgBXgB","hvLorKbcpBNHXoBP","9uLywKkBTGMoBBAoCdE1BlBnB9COASa","1tL2vKZDE5BTfsCDNiBOiB","h-K2kLiBA7B8BN1BSb","3mL8kLjBsBC2BhBZtBHHZZENNaZqCY","5-K8qLUEBuCZGVa_BFHHOZmCRGnBTtBWT","tgIolMB-B3BRCPuBb","jrJi_LYmCPiBE4BV8CrBMVcfDVP2ClBe1BNLLSvBHQxBQEuBrBNhBtBOQlB","n3HisMAXUbcBWcBQ","n0Lg0LEkBLStBRepB","r9IsrMX8BtBBBpBNLWlBkBkBInBIE","3lI-xMDUNLhBEVXeZ","v1I61M1BFDN4BzBQEEsB","riLqqMbXGJ8BTeSBOhBB","x8Io-MLWpBETLAfiBQiBP","hjM4qMAqC7CJQlBaGSrB","p4Jy7MJWvBkBDxBqBNGR","loKg6M5BGGfSLqBQ","pqM-yMLwBPBCQjBIRZ_BWES0BAGMLSdEtCRPZJGEcTCNtB6D1BiDjCmCpCeKZkBOOG0B","lgLg8MjBYrBBZjCGjBuDPaW","1_Lo3MIsBLSvBVAdmBX","xsLs7MxBqCvDtBCNiBCJhBSEMR","x-Ko_MckB2BJVSFexBAXPL7BOhBWQ","55Lw7MnBWjBlBYbBdKAIiBiBQ","vqH-0JoBNbkBbNbafELZiBZEXuBQ","lxH-5JhBDZafGGUNSnCiBZHRfdPKNiBDGXlBOLLKXTDGLWMIfODMCGoBmBHIQoBDWMJUsBhBETiBP","1hL40JHoCqBuDRIPdjBNXQMmBkBEXkBvBzBVDdmBRCDVSFGdWQEZNHHjBEPaDFpBkBX2BMDRfJWP","n5M62MDuBhDoBHmBRKGQmBdKGTiBEWtCMjBYRLGPTVZEMYD0BgBQCcdKlBXXrBElCbJGhBRnBoCbsBQ-BHwD_BOAIO","_wGu_CP6BdQBdRFGZMHYM","l7G-iE8BQCYlBEPSNX","z5GsgEqBGGcdiBBVzB7BIT","l8JmxE9BNFzBeA","5lHuhFaYVaJJXQfFTPwC7CQM","n5JwwEEQmBYrBaZATPCNehB","11I66EuBJpBeEUYBIUnBMPf","xkL6qEpBZBbkBGce","v8J0zEiBQJyBlCOJNEbUQ","p1GsmFDUkBWFWbDRXJnBKH","nvLosEPZ3B1BiCLIyBSQ","xtH8jFiBMGgBfQPnB","_uHglFCoBnBLPqBpBPQpBUPSBOW","_gLy1ECkCTWZL","z8JmmFTfkB_C4B2BHcdkB","11Lk1EBKiBIFcjBabBNLStB","_rJioFCWZaNDGnBZPKPSA","5gJ4qFYAXuBbFK5B","huKuhFJwBTC1BlBSNuBU","_lI-yFtBmBPHR7BILmBmBKJHnBoBa","7gM88EMnCYhBSMIsBVKGOhBE","jmIi3FVNBd2CONW","_6Lg9ENcRPRMLqBfCSlCmBP","5kLkjF-BaNkBbQdhB","h8Hs5FZgDdDfO1BdJUPrBnBZcAedSW4BTAoBcEiB_B","7nKsrF2BWOenBalBdFpB","3jKgtFCwBZLTeJdMR","36LyhFMCSZYIAcHUhBTFwBRKN3BQhBLHSN","z6K0qFIlCkCctBsB","97Hw9FNzBUPaCUSEa","7kI-8FDpBUtBOCaYNmB","3rLymFcGK8CdSnClCatBmBL","nlK4xFSKFeRFbnCoBG","n4HyjGrBLGpBiBTsBuB","__LmoFBoBZODZOHLV-BpBsCfMsBQGVSvCD","57L6oFCsBWGhBqBpBaHPuBvD","7yH8lGuCWHOlBBTuBnBGSb","xuHynGWUAqBccDObALjBtBOFhBLAcZDR","7qJu-FMyBeDDsBWUlBsBvBdPhBCnBRXgBb","rhKg8FpBPFtBYFUQTQcS","tmL0zFqBUZsBxBzBKJKO","9xH0rGYiBdctBJ","_3Ko8FxBWdPAlC-BCUQIW","jiIksGBKcFeaJkBXc_BT","_nLq4FaSIiBZqBlBhBIvB","nkHyyGEQ-BeBkBfJSgBiCxBMMDwBQAKZSKHoCfhBrBsBTNZQRVA5BfjBUbZX","jjM8yF0BYGkB5CBLzB","v6ImsGtBsBpB7BcXwBJ","_jJsrGE0BRETBPbIR","3uIuxGpBZoBdSOAkB","14Ls5FoBsBBQPEtBd","n_KugGWkBWETeZFNb","7jLkjGhBLFtBiCLMeFc","5kK0oGzBYlBZiCZ","5tJiyGjBMJLBfYfoBO","3yHo9GjBXBfiCPQOBUVkB","zuLyjGFkCjCFVbBd2Bb","x2JiyGfhBmCZIMJe","3iLsnG3BONrBUF0BW","zxLuqG_BDTPerCgBBWZoBwBDe","piL2qGHkBxBSLsBtBWPLsB7CMMef","l0J23G-BiBDQVDTcVX","3oL2wGTTErBwBU","hnKs3GeOVkB_BXLXNBYdkBCNcuBf","5mJ69GPuBjBYHJatB","35IgiHTUHFJ5BQFWQ","p7IqlHJfbPchBkBQ","ppIunHemBNcGanBuBTBsBfxBaLbGjB0BICTdtB","5pJ6kHdKPNXAGNmBHHpBoBc","93L8yGoBSK0CkCGMOZsBTPvBKKnBfDDNtBANnCOV","96I6pHLPKZDxBoBBIS","7kMuwGOSJQhCuBBYUWYAKwBbFBVZErCjDWNMIAXeEMLJJBL","r1JyiHuBgBLe5BO","j1IqpHJckBDTsBhBETcPBXYBdoBnCgBV","tjM6yGUQDSOECWf-BRIX1CSnB","pqLi7GfuBjBDdjBCPcIkBjBSI","1iM63GZiBlBgBUONmBYQfgCC0BTQlBblBSNpBsCrCY7BAhBjBjBCP0CH","30Lk9G1BIHfiBPiBW","nsKimHN6BbHdrBCLmBaKZ","tvJksHOkCfHPedOxBTSvBKWehBmBGAnB","zqH-5HHStBMnBVENmBAAJ","nyL2iHlBXOduBNSMDU","lwMwhHRVyBhCG0BViB","riJ41HiBOBQVeNLTMLLSXII","9hIu8HQ6BJUNLhBYjBlBBTkBSEPRHAb","3hJ04HmBSDiBjCMLZKhBiBN","rvL-oIUUNwBzBGLNKfmBH","v6MqrIBVjBTW3BkBUA-B","_0Go5CwBBOOXsBIyBNCbtChBNmB3B","37Gu8EVDG8BdCBjBlBOe3BmBB","tkIiiF0BSWtBAuCXSoBQLcjBF7B8BjBFOVoBLQhBlC9BBV1BbWVUBgBmBDnBoBP","1-H6mFuBQkB0DbuBNBHtBejBhBTAnBbD","34HoqFQcoBWaFDa3BCFlBnBC","tsHsyFYSqBIQyCnBLSfJBdSRoBRCIvBXQRf","5lJu0HvBnBMPsBG","vgJsjHpBuC9BFNckBBMgBcODUeNBmBgBcLckBGENdxBCJYEGRbEDRWbK7BOCS6BDkB0BjBOIFQXEHWEWcQIJEOdqBDrBVFHiBPBPQBoBbaOMiBXeuBYFQsBrBgBqBiCRwCNGLTNAtBYLgBjBFN1BWjBeGNmBIAqCjBER1BAD9BaPJZTBfuCTPNEXuBMwBtBvBTaHpBnBCAnBzBJRSPDETdETVM7BeWUpBPrBMFgBYJ5BjBUdbFKXhBaTBZxBTfEJVWXyCFRXM7B4BHCTWQIJaYiBNgDSXhBuBpB","j5IouHX4BWQCS7BzBZGHjBwBlB","vzJ-7Ic6BZNRGHf","nhImuFBUePSqBbiBhBLRQZXRQRjBLAerBgBN","t9JqnFBKgBBKKOqCoBLKWjB2BxBoBL1BfKfVU5BsBABlBdT","lsKmmFwB4BTkBLlBTLjBOvCZFYcBDOhCgBlBTVIvBpBoBpBkCFwBVWIKW-BP","p5Io5FCesBV4BAPwBVDJS_BVGbpBRoB1BWiBBU","9zH2gGRqBUBoBaAevBCBKRfNBCZbnBdOHJiBtBoBBD7BgB8B","1uJ4mGKmBZKE0BdEI-BpBgBNBdiBfjBcZAddEVN2C1ByB7BcO","r7L24FaQBiBf6BoBLuBQLwBMRqBJsBqBrBuBVBDQcMXiBKaKJQYgBBQgBPcXEXkBNDFURPnBBFdnCKJMTPXiBlCZBYgBUBYfHbiBEQoBFZsBQaFUQCXkBGQgBOXiBjBPrBcNDxBmBThBdJaVsBUWZOEGRPRhBFRQpBToB9BHpBenEQNVLN3CMjCJ_BW9BCrD4B0BvBmBOcF4BgBelBeKoBTewBHItBelBaIHVQlBSaMJM3BQUQfRX7CGSjCQF8BkBiBpBeKQnBcI","t7M8-HlCiChBiDtCBpBPfSvBrB1BPQVwCTPhBfFYRoCeKYuBJQVuBIMYSjBQEehB","n7MslI7BOaOBW7CM1B5BfJBTsCEUaCRKBwDE","8-EnrKcDBqBRPVqBVTMpBPNNxBwBgB","m0G5nKIuBUbIGhByBnBbLXeC","2vFv-JYIkCNH-BpBZLSfF","oLhpJULoBqB7BKNJFxBOP","iqFlxJILOwCPb3BUGzBQX","6H1_IeKNmCdnBFxBTZAVOL","00FtwJaLIehBCnB1BOB","4vG10JBoBcGKwBNOSmBbMPPHiCtBIEhBZDRdFPQBTPNlCWcGVQGiBTKdSIAV","qOt8IMcYNKiBJaSICWLHAOcYXmCJKNTJKYeCsBVXbyBHTcdtBdGTcKIJRvCoBJFxBjBUJvC","iyI9-JuBuBenBOQHWLFe2ChBHjBrBJnBZT","uD5wIcENeMgCbHNT","89I13JcgBKVYiCxBP","86C3yIa0CaOQDX5BOJGSUCA4BYmBTQZRPGHGISdUflBKRScGhBZ1BFxB","oDtqIEwBXNDhBSTTvBkBPKIAoB","kL3rINwCFfdbFdMT","u4CrsIfNQ9BYU","4pDpwIaqBIHCoBFHRMBpBfF","20C1rIgBfSSTWIeHBiBmCXARRKJHdfZE9BKE","uwD1uIMeJiBgBsCYHwBuB9BDfOpBRLvBCNkBGR3C","4xD_oI8BIO8CZHBTfBFNhBODJaXNV","o0Gv7Ib4BTRA0BLMlBpBbapBBQxBJlBmBkBeJuBdGhBaLMC","o0CjpIC2B_BJCnBWcSnB","6LrjIlCRI7BOkBqBU","muGn4Ib5BIJeKISCY","y8CrpIUYDbeBGkBJMLJEe9BgBDVUPfFBd","qqClmIU8BJMWMCWbBVQQcG6CRMAmBNHTMrB5BUBQUEdSVInBZJBReBB7BTvBcc","6O__HVoBzBRKbIFSOanBOB","ukDt4H2BYNQUELW7BPHlB","s6C5zHMcZAHI8BBKWToBRONTTMvBFYfDxB","mzBtuHSACYRELbJKQUPSPbEdQN","wtBptHIUWINWNFDfbEIrBaNMK","0zG38HFgB_BdafVjBiBO","qS_pHkBoBLiBXDHYN1BIVQC","mzHliInBJAZYVQIImB","qcpoHcc7CMShBSO","siBjlHbHATInBgBL","ksI17HqBuBiBDFiCPAJRLOrBnBH7BSoBSF","wcz4GW0BS7BIwBQlBIILcYQQFAOtBmBM6BzBILQJPLSNhCgBDGNlBItBPCQPCFP0BfYjBChB","29Br5GWEYVUS1BuBnBfMlBIB","4lLpvIOaiBfOoBcNJuBRAPdZI","iiB5jGRbIVmBjBCyB","izL7gIVFRjBgBJWO","8zGj4GeyCYPqBiBQkCvBVjBmBVZPYhBDMzBP_BQnB","wmB1hGS8BVwBrBfJhBERWc","2hMpjISN2B2DrBGtBPVSRDX_BWIKgBGrBYCEVlBbcF","ypCxhGJ8BjBPHd","0sBh7FUgDjBBXVtBKPLD9BLQLhBgBZSkCoBRVxCe6B","8wG7sGSSLsBZSLFBlCUS","uvBh2FZ2BnBb6B9B","exxFhBZMfoBIAoB","o4J35GdBHb6BXIY","grBvwFmBSO6BaTVuBlBFAbbX","kBvuFAyBMKWTgBC8BiBtByBHUQiBTSTDJSrCGJnBaJZJLnBaEiBmBWIPTAdfRadHRRBKvC","6nBjtFSCCoBRkBbrCMhB","84BvsFoCGNoBjCZ","_PnqFWAEUTWnBhBMjBWB","8sB1rFiBKDeY6BTcTjBfCLTBnBQKSL","4rB1qFZiCMOIiDqC4BZYlBblB_CtCrDeFSRKoBODWvB","gjCllFpBLMnCeU","wtGr3FaBG6BrBI","0-HngGuBmBHgBnBJNX","lCzjFgB6BbCNalBTAvBGJWU","ozBlkFWSDyBnBhBAXKK","pGr_ES0BjBFEqBdJFnBiBbPnB2BK","guF3oFf_BH5BMVyBoD","k_GrzFrBVUhBBTUQUuB","zYr6EPmBISqBPUoBHepBJ3BrC","gGv6EkCyBVCIajBmBKQ0CpBRlBUGS4BbBNIKQITUEdwBFdNINoCLJVU3BKF_DWUOpBOC","hI32ETPHhBGTgBTAkBQMTM","wkJn9FQgBjBSNFJRIVQJ","i6Jj7FiBImBROsBnCeCdTP","jJ1mELiCQLUWPcXKGlBdUGhBVEALOrBgBX","g7Kl5F0BOX6BjBAbZGb","kyH78EwBiCEsBTQFeVZdDQwBPCjBzBbKQRR3Bc2BOBcZLrBeJ","koFxvEgBYBehBsBZGbRIlC","knE5lEiB9BiBmCBgCVdnCbHbRHE7BUQHgB","ukKzqFCoCvBCEpBOIEJBhB","0wDxhEeaLYXIjBpCmBN","-sE5_DdSGyBfUbrBWBDVZADQHNMjBJrCuD0B","sCz4DBmBsBtBGIVsBQkBnBKhBnBVAWtBSDAlB","guI92ESsBvBWFxB","pE33DNqBxBTMZ","kpJ54EZQfLCxC0BS","6jDn6DIyBaiB3BIApC","6hBp0DEoCMOLpBSTkB4C9BMZjCPQFFCrB","CrvDfdexBQ0B","w9IxvEqBAnB8BGKOZSUTqCXVFQVDEeRZXIRHlBSPtBhBIGbYAPjBqBAgBlBMUMZSGMpBeH","gnK36E4BiCjB8CtBvCM_B","m2H3mE8BgBKYNWjBBb7B","uM5qDnBoBpBTWpCOJuBOXe","gYhtDM4BhBKVLBVUNSO","-rF50DP0BNRVOTHBPgBb","whHt8DPOIMcUN4BvBJTnBKpBSEMd","sW5lDcCEuBgBOjBmBhBvBLOLD","1WriDEOaGvBmBB1BdtB6BRQoB","1ethDjBRW5BOKFQaS","s2BnkDEwBRMfbDVgBT","kwErqDS6BnBQTFHfeDDd","4rChjDWeTMOmBQCFPMHOSCaRcNJPKNlBzBMNlBCZUDShBOW","6qE_mDGyBNHS4BPCFrBrBTGPOOULBT","ipM39EmCmBuCQAiCZOfFPOvBjCLEbfZBEVUE","2H76CQMLiBnBOdTLvBSTGUkBKQxBKK","13Bj7CFgCCYVdtBLANUhBWK","zyBv6CJsBQRqBHoBgBZwBpBAZfN6BjBIO5BRIZwBIlBjBLCnBVnB6BLOQUNMMUP","zcz3CX2BlBxBNAGXqBXJnBee","pY55CMeSAGTiBmCPGfPZlB","64G5sD6ByBRqC9BK9BlBCLkBEGxBoBIAQKJ","kmEh_CoBXGyBRCZqBvCSKlC-BYLbVHchBOI","o7JzgEcHT4CjCtBMzBiBF","gwDr7ClBRHX4BEGe","orFxjDCQcDJ0BjBFHvB","-nI7zDUiBJQlBORFS1B","s_FtjDRdFnB0BWDc","suE58C8BHMIxB2CxBP","2oN3_EOQURMGGyCNkB9BiBMjBHnBUvBPZ","x3Br0CxBahBNFjB6CE","5yBv0CeMNmBnBdGdYH","upKz6DbpBoBjBYc","pftwCT6BPEjBhBMRKSiBlB","2_BvxCS-BpBIXXdKNvB-BIQT","upEv1CQFUmBZkBVHHtC","5wBhuCBsBRBhBeNpBT6BpBJEfQHJnB0CFBeYHCd","utLvkEkBCMuBNahBJ","83C7tChBTC5ByBkB","omC73CacUdIIBYZclBZDV","smK10D0BCQJXyBvBT","9sBxkChBpDENqBHNmBSW","6jFxwC9BOf_B6BHGgBkBM","q_D9rCVLDnB4BOES","1hC7nCaCOSNmBzBfYlB","wzDpqCWHKOYLUcYBa6BpBbF8BXCnBiBXHhBtBfqBXHETMKMLBTSALjCOAYkBSLDxB","W1kCXkCGoBVOEYdbjBAGmBLUYsBGYJEbdPzBdKVdXAvB9BW3BSKedYKeHAcsBOBQeee9BAtB","uMjkCISQTcGIPI8B7CQJjBYBAhBWV","s8Kl2D4BIA4CJOpBDLRtBNOpB","yrBjlCFkCpCRMrBMDAmBuBxB","5xBnjCJhBShBkBU","oyB7jCqBHMakBIPyBZvBPURH","v3B7iCJoCHf1BXU5BQCCe","osC7kCmBuBqBBLaTBdajBRL_Bac","8yKjxDmBUMcdEHQNFV1B","ulC_jCD6BREdRIrB","pRlhCFeSyBRJLedAJpCeBQpB","8E_gCHwBTEFYRFJlCeIUT","3qB3hCW8BTSdAdcdAObcAE1B","lnBzhCH6B1BLYhB","83BrhCJctBDEdOIKT","11B1gCYCkBbMMLmBZHXQISWRYoBEWdSrBbBXdJUnBRJOb","gKx_BCkDXTOwBVMjBTNelBAUkCXUBtCdJGnBRNAPWBIZamBQALnBYJXbGTMK0Bd","tgCn_BjBNKjBSDmBiB","m-ElpCOwBzBSClC","orE1kChBvBqBXQIAsB","gkJ_-CPGNZAzBqBU","wb7-BgBmBYJMSAMXPBsBURISFedeCoBTTROXLPvBnBnBMTGUeKGnBMKFnB","3xBl_BWcjBmBLjB","hrB1-BiCgBBkCiBeFUddTI","Zp9BYIEkCzBWVvBWBYT","qvGrsCrBJKnBmBKIe","olHhxCQayBbYSgBTMkCfDdkB5BTddWH","ivIx3CVGZLNhBoBRMcUE","gkK_jDKWJGNPLGcSAeTFZSPjBVGGrBoBTGpBOFmBMDgB","tKh7BM2BfOV_B","6d35BOCDkChBBJXaL","89GhrCXFAXkClBFe","pgBt5BNkCpBwBd7BSKUlB","ysF1iCFoBlBNAnB","7Tv3BeYATM8BtBBTlB","wwCh4BfDBJarBcW","48Ct6BsBiBDgBdDhBhC","-G32BesB8BTFkC5BRTKRTEnBfcNHSnB","okKpgDSgBkBdgBgBVNVyBTCNZTFHb","ymBj0BMUJyBrBTQhDmBS","ksB71BWeeKLSjCNDX","4pMvxDVDRd4BTAkB","x5B31BoBQM4BRLlBSXT","ovDp5BkBDIMB4BTCJP","9Wh0BWyB2BCBSbUKMyBtBIGlBwBGyBxBSLJGTjBdIbSJ","6sCz0BMJIOVuBlBRlByCfvBVSHFBnBsBfmCQBnBYZ","grEr4BzBkBBLSxBmBG","4pB1xBcQJejBMAnB","6vCzyBTwClBbEJUIHvBgBL","3cvwBFyBeTIMBwBtBVFnB","wsNp6DgBUYHWsBdUVBPZ","2kD5zByCgBwBDAsBZIrChB","1_BxuBLuBXV9BQyBhBCVOYSf","TrpBxBdOxBYJLlBSAAwBQa","mrM3qDASNDQiBJShBVAtBMJ","grCvuBEOSFBqCdIhB_BQd","klC_tBKIPeeJDefehBGNNDoBxCDRnBJUNHEPmBPkCGBJeFGhB","yrFn1BfVFfuBUIW","mwCjtBLgCPGSuBtBORbXMO1BUFImBKCGhBMAAlBQBTlB","4hBrrBcIIeSAKuCBUfRPYYEOmBkBKjBsBlBKDQXlBlBILLYXeISdXRHnBIHQSCL_BrCINeE","gqLl-CP2BZSxB3BwBhBMQ","8oC5rBqBcPyBdEHLdMATdMNlBkBBOSMJBd","gtGt3BTBPf-BnB","gnFhzBD8B5BTDVaGMLDb","6_Fj0BnBDRfoB7BOBU2C","iqDnsBmBQNoBNCJvBVMJdWN","00Kx1C-BbD0BxBE","9H7lBSmBL2BjCeRJSdC5BMT","w_EtuB2BsBEc9BL","sqMthDeSCWbejBCJP","4mBjhBSJEWnBKAJdUExB","49BpiBUKOmBaDGM8BVKkCYLMKDemBSc4B3BORJHb3BH9BOGvCNWHdfbEdLZ","82CljBEab2BdOGXSHNbOxB","s5DnmBYCKQaTKGFkBKMT0BjCGZPFlCYI","4oH11BUuBvBKfrBuBQ","soB1eCyBRBbtBgBBUnBQABS","-jBlfeKCceLKWbUTF","0SleA6BU8BTMZNDMbZJxCIFWQUnB","qqB5dUIDmCzBbEPcENlBMd","yExc2BqBCS3BJJX","2_JhjC0BNIyBtBH","7hBpYZBChDiBoC","6bpbcKRyBUMAQhBQVzB","2kGtoBNvBmCKHQ","m6B_bcwBhBcBWL3B","8iBxayCiCGbawBdKNRjBU","u1BxajBqCEkBtBWBclBHEhBLDvBAlBWCTcTExBOKMJacBnBSKMTUIQnBMADyBSFE1BMB","m5F9kBROxBAiBqBxBBEtD0CS","o0Cta1BZCRkCD","ouDzcG8BdwBpBzBAdaY","gtBvXCUpBWBMWQCwBKJIMLwB3BbTblBHALGbgBiBiB1CYT","8qIxxBD0B9BQe1BWHHlB","o4ChXbNatBcSIiB","-X1VCuCUeRUnB5B","73B1SRJInBPd8BgBPmB","8jC5UFuBbQEcRyBTRXWPqDJCD5BbQVXdGHNRSJqBXCNtBcNKbgBN6B7COAB0BeQEdSAGnBuBpB","p0B3TYUGoBfVlBSQvBIK","4M7RNyBbJBdOAHlB","_V5RNYWTWUBQLiBRTlBSMoBZwBXxBOZTVOdFlBgBGeX","snB_SAesBLKmBkBKXeCYbDSfNjBpBKRfTOIf","q6I5wBaSHWVGVHLZ","ijM9pCnBPNxBQBoBiB","0rGthBasBrB4BJTST","pZ9PnBULxBUHiBM","jGxQuBSBmCXATdHd","4lBnNdXqBxBNxBYSKkCAW","mnClRAQUCKVQBQW5BiBflBIX","jlBpOFmBXUhBLPnBSHQQcV","3rB9N4BgBUoBR4C3B9BLKXnBfSjBJI7BQyBI5BgBEiBhB","86BrNUqBdgBLBBlBpCWenBeLHlB","y2C7NRJCXgBjBKIFqB","1hBjMOHEYXsBrBVIvBUb","_U3I3BLa3CYwB","1vBlMKmBLgBdQPJUvBDV","2qLl-BQQaPKGGQVUAUXNXGdXFP","mvEzR8BPALiBQJUZFPgBxBbFZ","-oFxSJUxBIf0BIMePIc1BiCA5BFJTMCdSLFvB2B5BBlBoBQPe","gvNxyCYsBbWIahBxBQpB","oiBtJIwBNYhB5BIR","4nKnvB3BE9BhCebaYiBC","6vCnJfjBBRSLiBsB","6zB1IjByBrBbCoBtBOPkBxCESnBMAGnBqDhBiBK","knDpLiB0BdYlBHM_B","6nC3IWoBYLOcd2BPBblBGRSBNjB","8hCnGUSCSHePCEvBdoBC7B","oyF1QwC0DfARfVWOwBVUvCCbhBpBQWaBQlBKKlCeDTbTGBzByBCEKcPWKeNgBGNvB","wDUfTSdLZgBDFlBsBAMkC","87CnG4B-CZHCK1BtB","2mDpGCYSJIKJmBxCBDxBaIKd","y0G1TE0CZIbtB","qhGtPcVc2BnCUAKVRKlC","wxM39BxBvBOXwBWEY","k3N_rCYgBJaFnBdMDTkBXHReJBgB","m_EnJ4B2BEQTCmBmCDsBpBVXCUtBTDJ1BpBrBRBBTsBhBQG","-8M3iCWeFQHFZiBjBLNdUE","whO1uC2BHUKCsBfW","kc-BfVMR0BNLoB","6PSiBuBD2BgBCyBkDIoBPUTTElBZxBlCtC5BlBmBL","8lKvnBYOMRSKEgBVgBnB7B","g2HxUqBWKVWQQXOKWwBVyBxCXBnB","lkC0BTSDkCLJArBfNBV","tCsDUckBROciBECWXOFyBfJLdZARxB","s9BoCgBcIwBXMJoBlBStBTN1BMKEvBOBCcUMCnBOLMK","15B6DXOb4B5BcKtCgBcatBuBb","2gLtrB8BOmBJTuBpCL","2D8EGuClBUAtCgBA","3hB-GXLU5BmBW","i-D0CfHgB9BCeWS","8mB-IhBTkB7BOULKGoB","7kC-GYkBgBHAUSAhBwBRLTUlBBV7BSAClB","y_D8CoD0BA0BVR_BLQVPbLC","-9FzBLJE3CMFaoBaGHW","4vNr-B6BcR4B9BcxBFOrCoBJ","01IpQnBBFbcRiBE","4fgNoBqBgBTA6BZHhBtBdB","ilE6GKoBKDMhBKiBjBoBRDEdTZCL","7rBkNgBAFSSkBAOlBSRLFhB","okM5rBwBgBwBGaYhBeZCtBlBZBARiBB","qtJ3TyCOHkBzBSlBzB","qiO77BZgBhCbBJepB-BU","myH5BXFCjBVCEpBsBH","4mE0LBwBccMwBvBjBFvB3BGAReDWf","4qKjVEgBnBsBdCjBpBCLoBDGZRPWF","qlMljBPGZTSnCgBiB","u9EiLIaWTKYxBmBPHBTId","1iBiUYoBelBaYCaLKFTzBcZTAR","2zD4RJ6BtBFMhBeCPlB","2hNhsBGSNFTa0ByBBafGQqBhBAFRRGVXjBEJTYJEdcJMlB","okNvqBwBcWFCaZsB_BMPjCSFAT","wxC6YQiBLQZATd","mLnwJQgBgBbYMGYrBJamBFW1BtB","-oGhgKkBRFqCvBAInD","mqD_5IiBHScAkBYCSkCVWLHXMjBhCLcG3CLRPGSd","0Kj0IwBIE4BlChB","muD9xIiBRWSeDHiBXKEOyBUISeBCSRYVbTCNbbWHbfRDnBVFEV","kD_nIyBaEuBaSXoBJJCpBRCPiBJDClBSf","iE3jIUiBUAU8BTFDWRDHmBhBoBK7BYJBlBMVXT","qxChtHcAefMCGUgBINUEoBVCNUfPTKpBFRbCJUSBNPNRqBRrBUHM5B","irClrHOmBByBTFJfRIMZJlC","ysC_qHqBBd0BLnBXMazB","-_Cl_FmBiBA6BLKbHRUJTOpBUGQJTf","7U3xFWUb6BZVAlBERMK","43C_uFCcVNZiBFrBfaOfWJ","8vBzhFQJMKBOjBICkCcBSUa7BWcedOIDrBaYaiDPKhBPLfzB8CAyBRxBXmCxBHEWWOHiBRdHSfjCEbwBrBQrBbtBRCJPF3CkBwBOxB","kcrzEaYL-BFWfOJT","bvqDmBeLyBkB6BLmCWKMdeWAacHGceKTeLDDZPgBMSqBDQqBjBRbSvBHAThBnB5BJc8BWGOoCXAFxBnBRRdRmBLHSdRdFtCnBKGiBfDJVIRQSIJElBFTnBJT_BCXwBKRwBEOeGGUYPqBcWVAoBXUeKcTAlCFRPAXcL5BuBKMJJlBRP","3V74CuBMXmB2BoBoBZMSJYYEOyBbJtCmBXJdKDTvBJEtBkBBWaOAbhC","0B9pCFUYJAyBVgBfLMlC","66FryCmB0CWfY2BfQNqBgBCIULFVWiBqCzBIa4BzBQVYNRCfbNlBaPbdOTZLMKSXODnBUVFnBMAQ9BUGOVXjBkBDhB1BDnB8BAAoB4ByCc1BeH","1gBlgCqBJEmCTAZwBNBFlBpBIRUgBrDJxBkBMYc","utCpgCmBuBYHQkBnBgBZbHdQJ","y5B_mBeeCcLTXerBHQjCUSQnBKS","nuB1kBBUjBSQkC3BICPeBJ7BrBICrBREBVQFQU","s5Gx1BQPaMDMZFGUYEAYlBLbgB1BLH5BOQUXiBH","40CreWmBcBELAyBjBETRDxB","69E9hBqBIKcMLMINyBVOXBVfNG","-vBvRE8BNHCbXPbGETmBLWVIY","4xGtiBqBIDaQSHezBxB","8sCrQImBe6BmBSJYTDjBhCtBfANgBB","mT2JJ6BM4BMOUBSeAmBWGFYzBKOoBxBYbzBAnBhBGLZRCIxBeTBxBRKFeTbLKA3BNJGNuBoBeRmBzB","ryBmNRiCGUQDGYOCKdYoBO5BuBHBYZiBMKQsDTMRLRxBTJCdfBZUVwBrBLMUHkCYmBViBjBXD3CbKLmBhBDRoB5BVHoB_BDOlBJxBoBRLRTGGxBuBOBoBYyBuBHFdfBBlBZtBZFOdPxBaHMemBHc6CwBrBKaTcgBQafXlBQvCUKQoBWIYPJ3CMIIlB","1qBmUGmBLIzBdIb","6gF-NKYYCR-BZCClBRvB","84Iz_J8BiCIwBWPMiBkBaNYKYQAEUFqBRZZSOwBRCVftBWPZNOIyBfrBBkBiBmCLMhBTG1BrBzC0BBKNCxBJFIfVRxBIDJQTqCbPlBPYNbgBjB","skD5xIMmCXiBFNPOdtBCdmBf","4wJx5IQGKrBaMX8BWsBVHJcpBRWjCRtBUPKU","O_kGWOKiBvBVhBeuBRUUAoB7DUCRePEZSBVRDb","s-B1qFQWkBVYccBBgBfoBpBKzBzC","uoBpnFrB6CWoBlBQhByBASJCnBnBO5BoBSE7BsBJNnBWJKdUA","4oBn-EkB4CFI_BZHWAR","gnBliFc4BUGE6Bb2BZiBpBFjBWnBuBX0BKeTITgBNBAvBKSSTHlBMIGJUtCaLRRZAAoBlDzBFnBQAMSPDCKaMMpBYAYdsBSIHPlCoBBDyBkCZ","s9Gv-EmB8BvBkBEUjBKEkBP5BdDbhBEPsBDQf","3xBp8CzBkBRVNSehEK6B","83E7xCXJCxBKNcK","02BvuCOwBPWUwByBXuBwBMAAXTADR8CdKxBIGA0BLCZyBa6BkBmBSFAZsBcQJOSJyBjBMDU3BblB0BIUWIAqBaCf2BBTRHJjCfMFVhBMBuCZnBObVRJUHbPehCFU7BMBCnBjBTJsBPIRHEtBFLFeLnBXGNhBFUOKJMJJFxBqBcSVUGa3BbjCSJFfUWCnB","-iN5qEODUcqBEMlBMCKsBVWFiB9BBNbbK","hT59BAyB7BNpBWQmCpB6BgBaCWbIhBdbCYUekC7BxBAeZwB7BTZwB1BdPxBqBeAtCeoBKlBOcmBlBBNbFhBvC4CoCOvCQECQMbSUeAhBtClBRDVkDWOTeAQR","xmBt5BGYkBAASbGNcPGLkCZF9BtBCLWrBGMgBVMKkBJ","ohF19BBkBQBGbgBS2B4CxBA1C2ClBGRNCTwBJrBDhBlE0BWVpBW3B","2nBzuBeIPyBeUPUL8BEYQERoBKIoBTFUkBBkBoBBwBPjBTuBjBgBQSWJRoBGUmBbMGJwCXAHnBTEAVvBMNnBfRenBFPxBBelCxBRM9BMDMaSJBTYdLnBTCGdTTAlBPIOjCYK","imNniDEcgBPMIaPqBwCfAlBYbVZBLjC","siLxhCoBSMuBMTJlBUYgBC4BwCAuBtBKPwBhBdVkBZVjBKrBnBHbOrByBhB","26EhWgCMMmBKJWaWJBfaIEORQkBcUVWOFvBaHMOgBDCSiBaAYNIU4BJKhBDSwBdMtBN6B-BsBDHapBICeWVUQHU7BWFkCZHdvCRILvBlBFPbTFXWpBELlBXONJCZXAPTJEEOYWHOXEGYbZEvCISSLaKELHTZKNXXMJlBaLDTiBaIHHpBUIY1BOANjC","6sC5KBuCaISiBIZsBLgBmBoBEKHb5BWBCROcuBkBDUXRTQJkBYIRoBHJJKHqB3BMFUTHnBqBfHBTeVHJXMrBtBNAANWPDPRGDRmBJWpBvB1CMCKpB","2kO30CgByBYVMKUlBWWgCICmBqC8BPkBzBDRQMkB2BcBgBPBLTJaLDLnBNBRYTTTCbqDVDrBtBCPWIBpBYbNRfYT1B5BLDzBgBgBURoBGGrBnBRDlBAL","s3E5L8CoBBaOWHoBtBGd0BiBGJeccHecaBeaiCnBXnBhCNCR3BnB2BfFLKHeuBgCpBGPJDbtBDBdlB3BnBDBNedDbOBT3BkBgCOFHhBckBQvCQceNkBsBMdMIAPzBtBGJdtBqBZDRSAO1BUI","5nBkNkBqBVYxCCAPULfJOT","w1D6N0BGKwB8CBGYNKRHDMCmBVHTmBREVVZBHTTIBrC","wmByYSKQiBgBOAmBLKnDPL5BWdUCIlBQD","5-B12HFfapBTTKPWKDmC","92F7wEBc_BQBaVaNzBcEFhBeVIMGJOM","9zF_7DOOSjBOyBHgB3BUEpBPjCeF","9tF31DUSKLOMIoBHYZHEdJKALpBENVCTYM","_rF1vDYctBiBLfpCSd7BTFIPsBLBXyBGYLMmBYO","9sF9nDNwBYjBcENgCdmBrBaDLXDBdXGQZAnBKKaPGlBQM","_xF1jDH4C7Bb2B9B","tmFx-CcKPsBhBZIzB","jwF3-CHeMYNYTBHVTDDdWZSgBKZ","r2Cp0CNoBhBLQxB","ngGj9CnB0B1BbGNYKkBd","1_E53CCcOHKKJehBKFYZhBK3BWeAT","r_F_6CLoBbfAlBgBG","jlC1tCrBWLYPnBwBZ","3uCruCImBlBCZcEMRrBcxB","nxEpyCSIeLKYRCbkBhBIXNbpCsBaSvBMC","nqE_wCG4ERgBXDMtCNdUNDJZGUlB","5_F_0CcO2BnBSCrB0BXDTiBXKAMWKByB3BIrBhBwBfQ_CTfGnBW0BWO","plFjyCNeTDGyBJLNIEUZIEdXLDXeOUfWAKb","nnCtoCTgBdTJnBmBH","7zFxwCJHc_BcOGe","xqFztCMYaHAyBRbXWdFBbVVYR","7hG9uCOQTa5BbKPgBM","vmFxqCUQWJIeVkCtBYVNGVQDXRAZ","37EjpCCmBNURCTvBMI","txCjiCQsCnBUBlBWADZRAIhB","r4F3sCUYqBLcgBDMVEhBgBtBhC","rsF1qCR2BVdZQsBxB","_rCz_BFoBfmBpBDHXSrBuBgBMJBvB","ljCt-BZcbXYpBaI","9uCn8BpBbORFlBKpBQyBHoBWU","_vFhpCK-BlBOV0BPAoB5DYM","zuFnoC8BIL4CZCTN","pxCv9BgBqBRYRRLKQeJSVPPIJuBnBpBabDNjBbVIBXgBNHnBoBOGUaNIaclBKK","5sFvjCGUKBbiBCQkBUdkBhBzBTFAbALYEKb","tsC32BrBSXLOTmBNGf","vxFjiC0BuBVkBvCnB","nqFr-BAyBcZ4BmBf0CPBClBTfjBOIxBlBGetB","zrC3zBOclBgBVXCX","v-Fv9BZFZzBkCA","liFj5BbrBOV4BBbiC","t8ClzBQeSFVmCfFJWgBSaHQUBM3BYrB_BDbeCJbWxB","5qClxBeFKKTUEwBEUkBWAOLDPQPHCdLACpBdATvC","3_F37BImBlCVCPeCFnBgBPQO","z-ChtBdFOhDkBoC","hjCztBIyBdSjCNKvBmBaQNEU","hpDlvBqBMnB4BN5BchBEM","7sDpvB2BkBNoCXXrCFTdUnBeU","vxCxpBByBlBFXWPJDmBfBc5BaCGTsBO","_yExuBTsBTBDQVPJMChC-BC","vyD_qBT0BfAZkBiBqBV6BPLrBsBWjBDVNAQzBX7BIX","h6FnvBSZAvCOFegBD4BPS","7oD3pBNURkCJTXBOdbNAR","_4CvoBeCYWaFCiB7BKNVhBPAP","7rCrnBD6CfGClBPdQBGgB","n1FlvBNSTABLhBOuBzBTfIPwBEdsB","3oCvlBlBqB9BIGfuBPOKMlBaC","huC9lBWyBFQXRBYQuBZIClBzCrBiBlB2BQ","r4DzmBJYHTXcTLbzBkDzBRyB","zxCzlBIWZsBzBBRWXDFbaHGjBUBLYqBSJxB","hnFnsBNiCdMCjBgB_B","95CtkBZ0BlBEDWF5BWCuBpB","l9DjlBpBIPoBPXbKFRyE1CAU","tvFxsBOED8BjBOJV","t9ExoBXNEdQHcUCY","phE7jB5BiBJkBRLxCCVwBNzBfJLbiEXyCAsBT","9jGlqBM6CjBK_BxBYa3BZoBZOlBGiBMBQ1B","rrEjjBB0BlCU5BjB","zxF3kBQgBiBFgBQHoBtBX5BHcX","l6F1kBCUeGCgBtBIClBjBdQN","31FlkBIYgBPmBSAKtBK1CLWjB","9mE_dAwBQDGVMuBHejBLHT","5xE7apBTgBvCDjBU2C","_zDvYMmCURKekBOjB4BNxBXDRTF7B","vgE3YgCICYlCB","v3CzRJ6BbIHQdELQbfE7B8BiBIbYMCT","3tD1RPiBJddBQvBeM","nqDnSWaEXUAGcNkBbBhBavBFLlBLAExBSM","1-DvPYqBpBejBVWlB","pnDrM5BQNS5BQE7B4BOsBJWX","12D1JzBDiBrCMK","33DrCuBkBBc3BP","j9CsERBdnBkBtB","zvGnHkBaeFFWhBSfrB","lyDuGmBEPiBZCVpBQb","3uFcCa8BmBDSTExCbhBjB","t_EsEiBKOoBH8BLBRmBaDQmBxDOPJatBhBLBViBFWlCJbcjBOC","7-DwIvBwCVBHcTIKhDMMSbWMObAnBUM","vsEsHLGFyBrBbGhBkBIQX","13D-JQgBcbKINgBSenCEF7B","pmE0NhBgBL6BxBZG5BOWQJKlDNZUrBWANkCkBuB","z3FiHbgCQMHWtBezBbRzBYOWnBWWsBTHXKR","v8EuKBUlBGdqBLRQbwBb","trD-OoBiBCyBtBGZlC","t5EiQCedXPkBJbSvBQA","jjEkSAKaCJWRGFwBXVITPTOX","7-EuPKUPcEebIPVMRWCFxB","92GshBqC4BBePW3BTAoBJBNVcnC","llGqnB7BDCJkBZgBQ","r3Gw5BOgBQPuBQwBLJkCtBClB2BRLVOpBHZdZDHpBkBEehBgBG","52Fl_EYoBQdKuEqByDIoFW2BgBYLIIiBVWYOMbOWmCoBFYTFVkBAnBZD9BqBZN1BMO3CUDGhBAMeJQXdhBFdhBFkBxBPJZcNTdEfrBM-BnBEIxBfQEPcJEhDtCLMhBQIDvC0BcW3BUCd7Bcd","noFh3DFwBkBFAeOjBYWGoBSEIUGoBdXNIWOCeMGBoB_B9ChEADlBgBPFnBYFEd","xnF1xDiBsCiC2BIexBGJpBLKDVfNlBzC","nxF_rDGWcXIKLiBpBYXJBlC","_2CluCmBHJoBQyBvBFTeHJJKNmBIcTiCNCAcUYEnBqBCT7BYRSWCmBYWYCO8BeSRwBjBLFMDJbYAmBQMEYXBCbVLXgCdBN3BdSAOaQHmBKWTmBkBkBCYpBHCXRKDmBRICoBMcYFIoBgBGKSzCoCJjBjBNRGDd1CLZjBbFXbJoBLSRBRbIVYWAbVVEdnBOLxBILYIqBL-EzF-B_C8B5E4BzBDdmBpBErBQeBvB","vuC3jCBmBQUKlBSCGTMKSHmBlBwBEEM7BgBCebTdIQyBbC7BrBJfHY_BRHlBsCvB","lqCjgCLhBa_BUMHwBRI","hpCn5BJkBRKMUHUdVVeFnCOHhBpBMXUNUsDWFAxBNPKzBUY","plCt5BwBYQPUOAMXJEc8BOFSxBANmBPxB7BDAQYQZeEkBRYOwBPSjBxCTSVDBWPLGbbMBVoBEWVLJQZhBGYlBUKQyBEvBYRQ5B","rhB9zBiBkCfyBb7BrB6BXIQeNcM8BSUHSJGbZBZYIFbVNdSVuBLDgCgEHSdbjBSLJcrBNhBJeJJlBQLyBdJAaciBjBItCEFjBeANjBbNVIJTPIFajBSHNdBRdrBIFcSHGKHSPPlBaD7B9BBRUKmBHoBMCOnBaTCcVMkBoCeTkBGFhBtBOGfqBVsBHGKhBuCEKaJLUIuCRGTqBYeKyBmBOBadEPsBeegBRQmCiBeAedLKwCjB7BJKO6BNUVfVBDRXSZJBjBbdpBOXJIReAP7BhB6BdLGhBREJddTNmBJxBZcXTO8BrBuBZAIdVxB7BcxBuBDVSdJRb4CdTrBDOvChBALT3CEiBjBCnBsBFUxBsBFDUnBQoB0BIPLXSKWlBKCK6BYCQmCoB7BZ3CdTXMrBnBDjBMAKUOBVbGPnCXLVRUK2BZOHciB-BrBQNexBGW0BZGZ2DRIKeTSOUQHES7BchBJdQlBBlBSHSRJzBatBpBSTkBgBaHIRyBbVTYlBIKeReIWNCd0BZD7BZjBXGZmBPLQvBVzBBtCORWeUAJvBaUKHRjCWBORMKbmBYMTcEaZGHsBXIQgBFSQWgCPb1BIjBKyBgBvBE5BGoBSTaCOjBKIS5BjB2BXEFVVCYfSeMH4BzDMMYTQmBCZURNbATEQYCJbXLCxBMAIbgBbUYOHEhBsBBMNSKavBeWnBsCXTKoBRBATbTNIOwCYoBHUpBLfmBfIHmCcKKgByBUNckBCAdPJiBjCXTQjCoBrCOQCsBdLFiCM4BYaIlBRJFZIhBYLCPcmCIdSHzBzBUbJnBYCUSOLOlBThCQCWnBB5BeHCTqBGBaaSKCAPVNIPoBcNmBKeMAGUkBCQ8BKFAnCDLTKFlBgBGYNFLXAJnBVQNjBoCMMHCxBSAUbOyBaAMWHmBeEKQoBHSRRTCTWeabYekBRCmB0BWAvBecYCgBlBeKyB3BeABRXJBVQDSUSPGIEZ","vzCl1BeuBHwBRJD3BJNJG","5vFl-Be-CaQWJIeeOPdMRQAIgBKbYWUZE8B0BQasBSHWoCWZeMWZDdVAHQVNNQShBDjBUeUTWOGyB6BLqBsBgBdSDaYSNAsBRUSS3CJvBSHH1BEHSTHCYTGSAKaQLQMEdKEaqBJGKSUEGePUZInBPEUuBaFmBNKvBzBXHc3CxBXbaNhB7BiBRLRmBhBXPuBNBMtBRGLJT4BLB3B-BAJREJbuBNMVnBJZQGnBZgBdLHHQPOUIRNfnBCRlCFwBdkBERRNVnCCJqBGATRV5BWQbHLbGhBjBQRakBabmBSIWIJEUMFOjB2BtBHhBexCLBRmBZlBETcTmBYJuBIqBWeSHAZZIUvBdN","zkC3wBYAHaXWfBaRN_BSG","ruCjwBcWDkCjBSEQoBIMPUkBMJGqCSKCQZFLOVdjCSVPBRWACXpBvBAbaSuBjBKZVT","r2Fp6BNgBLBdkBYtBdDKZ","rhD7rBQFCSNIAuCmBPY6CeCG0BcDHgBdJVkBO8B0BZBQXMEeX6BRLZmByBFcvBgBPXLCVsCpBCTMCCTMCUlBVpBUHUmCeCMmBQCClBQCMyBkBFMSURcyBiBjBMwCgBnBUMImCVoBBwBYmCFcNNAjBHeNSHFFlBSNXVB5BzBSzB1BTShBfhBIJLiBjBKU2BKSYmBHJdZSJffAYrCTmBVIlBzBTmBhBzBXJRUPoBQEKjBWMMeFOZEEcwBOQ8BZOdHSZLIPVXgBS4BJGBPJITwBVJFdjBsBBlBTLERRIcuDiBjBMUF4CTSHJQlBHHZgCjBLJnBRLTIHeFZ3BWRvCbaWWAUtBGTf4BzCBvBJMPDKtBmBRQpBkBYMRDRlBECTRJWlBrBDIRRLfgDTDhB3BI2CkBWKePALdJwBpBXDTNBDWHLZzBUjBFLfcPwBRLETgBZjBfNSrBGAKPTTIHSMmCNnBRBGZThBRMFkBHfRIKhBoCHM5BjBLMRoBDoB5BMAYhCa8BHoBTSqBMhBiCeWKbaMIecPHVRSKVSDfdBVUEGLuBmCQOOFP_BPUHVctBqBRWyBsBGFvCnBuBR5ClCiBQYJWVHLtBYVAVYOsBFY5BwB6BFYUXVLP_CNFGJSCQwBaPX1BAdtBdFdkBFWQ","17F52BiBHLKIUeEJcWOJWXCHf7CBHfKGSfQKUZ","z2DniBAkCURIKFeoBJefHwBbOFgBKUqB3BmBeQNEONiBLBDoBRBHUjCCHqEPThBkBIaJWdSfNLKOoBLmBYRwBYLoB8BFOgBWHSOUT0BEqBzBKBKoBmBHJoBRLpB4BxCCrBiBFUbVDdgBFJLtBGDlBZQRNTURJZEdTElB3BEtDnBVVExBVEAiBTDFM_BtBDVarCbpB4BGFkCQWiBpBDoBed2ByBCW8BfUIyBfFlBOnBYIKhBkBONxBrBFCLcRWWIjBqBOGvBsBFnBzBjBNchD","3xCtXhBqDLJROgB9BD1BWX","viDlUCQ5BaUoBiBPiBgBMjCKoBHcMWWAe3BMKORGKpB4BUHWMWlBUHGMJ4BrDwBZyBLDDjBlBGDTTJAxBRCLuBVpBNSXBIblBGDTgB5CoBAIcMBe_B","7nE1FBQUSWDP0BrCLCpCSK","72DsCeoBVcfIFJVkBrBJDXOKyBNHxBwBeETTF","9iC0OCSRHV2BEkBYQB6BbcIgBWKDc3BkBzBLDlBJKNLgBRWQI1BPJDdTIIRRLFqB1BWTRoBRDRZLAVgBCKeaboBHnB7BZFAPqBBcaObSKaVKjB","n9Fj7DD0BVECeYFQbWOePWsBOCOXHZmBaYqC0BfL2BKgBWGduBvBLZeOMyBJKUURUYPkBsBVcMGZRNmBVPrBbNRhBJUNLCrBSXgBQQRgBYBQTMUWHwBgBDJLMvBYECUeFR2ChBBZOhB4CVEbyDzBHSiCFuB1CNFegBiBWEMoBN6B7BCAKMUYJKaaFAoBwBkBASPyBZXdIP2BbNfQrBbXuBCWaKedc-CaDO6BaNGIbaN4BnCUJBGlBRBBSdDEbQVAtBWOQbWMFnBjCTD8BRGZhBXGMlBwBBAXNHU1BFf7BORHVzBuBfQMgBFAeelBMETfGLgBBGlB9BUYnBmBJzB5BB7BPLiBjBBJZGEjCXGFJWRAnBUFI5BVjCCjBZKNtBXBJcpCLC1BZTO5BeBOeETFvCxBMAVuBLewBIV4BT","5rF_2CUoCoBPEkBccAQVWxBCdcTrBObbDE7BGReE","poGh7CUHIYeEI-BMlBasBQHVrBmBbHqBMPQMFeeLc0BAS9BKJYSmBH6BnBOFwBxBlBhDECxB5BAjB1BoB9CMCUfCrBWFAnB","rxFluCbaAwBdFTKdhBIRcEkBZ","z1EvjC8BSGyBXBPcxBBLNFnC","v1F5mCOFQ-BHWpBeTnChBLCV0BSC7B","hvCrxBEoBRGARHMG8BbGXjDRHCN-BXDxBmBqC","j3Cj0BKwBwBcXcAwBRCCSyBPARTDS3BQL2BOakDBURBVUC4BNbdEXRIlBfAPOfTkBhCExBTKDwBtBiCxBDPXDjBeZmBeX5BTDKXaIOcSZCxB","xqC5sB8BmDTwBdfKlBrBINvC","j-F9lBJSbBbyBNAJNanB1BHUaDaPEhC9BBVELeBEQiBCCOoBJKSetB","zqCkJmCiCmBBQcFaRT1BkBRbBzBvCkBKnBORSA","77EiMuBGViCpBNDTaR","snN-YQG4B2CpBWAnBVIJqBTKOpBjBoBpBBEfVfIXSEMXGI","0xG0sCZFNrB8BTCuB","ihGiuCwBDAyB5BV","stKw1BnBVOnBwBEH2B","yqM8jBJ6BZOhBxBAV0BF","kyCu5CGQaBFePOpBADxB","yoFwyCJYMmBTQTFT1BcBIhB","o_J07BnBTDvCIDsB0B","8rDw5CCiBgBUHoBfWJlBhBHkBzBbJAPUL","glIglCWuBMLUkBdNvBcNjCkBC","7DohDRLElB2B3BOcZIAedW","ypB49CTsBPdPWdTANaEOTSOOP","uyIqjCmCIAMxCgCAnBRZOGOf","6I2_CGwBZHhBUHnB","gkEy5CYuBaVEyBjCDSV","q1Fm3CxBAdnBSV6BRHqB","pmCugDtBgCLCJnBaKCvB","20E26CeaXgCfHXlB","ujG24CXqCxBE9BTKlCoBiBJzB2BrBKA","-4DshDRNA3BkBgBEY","56BgkDsBONsCZb","08BwlDtBWAcTHNKEfwBjCUK","2-J-jCnBAIzB2BS","0vK2-BJqCdXPKBjBSf","mzC4lDdrBOHwBYJa","tpCslDRwBeZUamBLCoB5BITYbHPKZfEjCiBMWlB","4xI2tCIYVHYuBtBUTtBSAQrB","hUqqDETgC5BV6B","krFmgDV5BoBVQSNKBoB","g2Fs8CyCBBSbamCKCwCtBDhB3BxBnB","g_L2zBuCuBjBCXN","s4Gm6CvBRHxBoBFeQ","oWyrDgBAYkBhBRhBoBTABlBZ7BwBnB","n3BmpDOavBcLnBIRSK","jhBysDInBLxBoBeJmB","ojIu1CXHHfmBPIhBOS","8-E-hDFgCnBoBjBfBVgBPMT","mzB4tDoBRGUrB8B_BbANcFB5B","ihCqsDKUMBCbyBcTKAehBHZKPbZCMd","giOylBasBLYRETJRlBMV","2mC2tDF6BhBCdRLewB6BGoBzCHdrCYzBcHMhBccExBiBM","1pCquDCWZWjBGIdLnBiBWFnB","wF2vDCajBO5BwClBICRgBVATgBFIzBcK","2RmwDT8BJDJVFKJrBQKaR","wsKmqCCKaFCoBRWdT","7tBuxDa4BUEf0BVAHhBUGGXPVPA","r4BkyDMOZepBBWlB","gwFuqDrBNW1BUgB","04Hu9CAwBWTKGCyBdPtBSTJBV","8iBk1DQmBhBckCAAYpBKLcPAtBfOZQSKNV1BTUNbTKNTwBZGrBkCc","23GkjDeAUMCUHkBpBoBd_B","srCm3DtBYPwB7BBkBLZhBKRwBDrBbMFNf3B3BwEYRoBCSWG","uuOmpBuBLV8BTDVZAd","vyBo1DjCBMTmCF","4qJk3CyBKa4BYPBWdOjCNRZQN","6iGirDGUlBgBPXOzB","3yBy4DpBZFVyCC","_jB25DE4BNOLVpBJRdUJOdGW","wpFyvDA8BvBEPRdBANoCCAnB","2zBg7DrCiBgBnBHdsBQ","6rD-4DbbOdYQMc","9nB88DPqBZAbfNlB0BjBWM","s8Du2DAaUapBkBhBtC","i7KuxCGyBkBKAQ1BwBhCDKpCWGOhB","ukCi9DDlBLfsBGOc","ugLyzCrBHH7BsBK","0qGmwDRqCpBNJtBQL","5Hu-DBecJOcWvBaKQcRgBZI9BTZ5B","huBg-D2BgBUoBNQTHAbpBlB","peu-DqB0BBcNJhBcxBvBDVMHqBK","4rL6wCGWbAMwB9BGH5BqBFIR","sD0gETIVHNWZLBPaDKdSFaO","w3Cw8DU4BkBAIYLObTOONMhE3BbyBLJWzBmCfSeKV","_hCsgERLNlC0B-B","k1E-3DYiBDQpBBLPFZ","x7BqgEvBBGT0BbUM","-5Kw2CuBBBUacT0BfSTkBKrBffFlCUM","tX0hEV8BLCdXWHOxB","8hBuhEqBIfuDN5BjBalBZPUbbpBUpBHCdmCLORKc6CH","imC4iEL5BmBXWQX6B","nFwlEN8BoBJ2BcQbkDwBEUrCyBOyBbKHjBWlDTKhBLBMTJtCkCbdZKGdLZUDMfWEFnBVTDvBaxBMOLgCIU","7PgjEaqBFkBPKjCACxBoBF","mhO89BlBWZfGfYJiBa","3gBskExBOAnBQPoBS","qZkjEgBuBLY_CHBxBYAOe","q8E87DeQP0BTMpBPAxBOAGtBSE","4pLg2CmCHF2BtBU","52BqjEmBeHYYSCa9BdZM_BPEPgBLLTcTKqBWSebDLPM","5b-lEBSVH5BQrBdiBzBUFkByB","0lKy_CmBeLoBhCPAd","g8G00DaMF8B5BJIpB","lsCwjEiBgBBeYMI6BVSTJdSFnBmBjBZfJoBTfQH","03IuqDEwCjBDBb","iyJ8mDlCXMVuBQ","id6nEXJYjCgBO","rNimEqCqBcRQanBalCPhBcvBdENeD","qjB2lEIoBOJGQTiBCcPHZaPnD","6sBulEXiE9BROnBgBDU7B","8oColElBwBbLIRJNmBN","yjI4vDHqBNCOmBVOZVoBvC","wnP61BlBFAlBgBpBYHMGZoB","ibqoECUVCZc5BfFXqBBKUAdMJMU","4gG68DXoBhB1BuBZ","40JynDKUNOlCCMZMKQV","mwOi-BSNSEMmBBkBnBoB1BLOvBnBFTjBwBhB","2QwoEDQtBcFaZRJpBKHSI","83J0nDCaSNyBADkBbqBNoC7BPGfPtCgBtB","w8Fw_D9BfKpBuBY","5iCgoEHcEQWGHeWTqBHGKpB-BXErBtDLAAT","uqG6-DyCTmBiBQBKNF3BgBYaNkBGOgCpBeRbbBEkBLGkBoBAUrBDtBahDEIxBrBDXbLGafcWMLjB3BUBBLbDDLElBMckBU","wsJmrDyBeAYXYfFXlB","5iByqEEWURqBKA8BxBBhB0BPDCPUFAPvBpBOHCd","70B8sEEdc5BSWBgBRa","2f2qEY8BSTSkCXGDYhBKjBhBZDDbeCB9BOI","2sC2qEAuBTGJWJXjBPWEMRXEJpB2BH","kY8sEqBBkBObyBHvBlBwB","yuE-mEDiD3BFbTDPwBCabEd","hf2vEnC4BlCIcvBgCHIxBoBS","llBmvEJwCVmBfCJQf3CgBD2B_B","xrBmvEyBGGoBcKMeVepBLE3CdSLJ","6ZkyEPFHfUvBWOOkBTA","m_FglEzBLAPkBdgBS","osB8yE7BXALcPQrBWG","1hCgxESBKRGyBxBSTTI7BQH","ldoxEWgBZadOVNLXQXYBAJ","o7GgiEcDEecFBajByBZJPdCzC","gpGqkEWBAyBhBOrBBLbcPETkBF","g4G0lEXZjBFRREZsBpBQEa0B","qXs0ETlBmBNEPMwB","uqOuqCS4BRDFWGOYGAqBjDd7BWLRwDhCjBABjC","-4H69DQwBtBEVSdNVlBoBYqBlB","s6JiyDgBCYuBcWoBHESUNJoBYcMwBVBNoBpBSNY1BRLRTGZZZdB1BtBxBafoBwBONHlB","7sBs2ETTkBbInBOASgB","zrC2yEccBMjBBnBeRDY5BWM","urF-rEJsBtCWfPGPiCdYGKV","i1OqqCcGMURgBnBFbf","jVo3EB6BYMeVKmBLFASiBIJUvCbxBBLN3BBtFsDd8BN5ByDhCATaBElBcHOdcyBiBTMdWCCoBcJAxB","ymBm3EiBiCoBUDURSTPbKI6BNCToBfLRjBbKVdbMlB7B3BCEPcLuBQiBJiB7BkBIgBJEK","q2J03DLwBhBMNjCYuBQHN1BaG","0zG0pEEyB1BHHVWDId","g7Iu9DWmBLMTGvBVWhB","xhCu3EWiBMBDWjCgBJFDfYFFX","xhB07ETHRlBEXkBNINOeVI","ub85ELiBVGJdIbWB","6uLssDA2BXMDgBfEGVWFVxB","wvI0hE2CEJUVDS4B9BW9BvCKHeM","tL6-EzChCYtBUMCmB-Be","8iLwyDlBRIvBWHS6B","mxG4tEAoBtBNETOGYpBWBEO","wkGwxEVQVdJpByBe","-mLixDcQENIOLIQcJOjBCdT","uqBu-EJagBcEaHTNEbVrBKFTbHKpBWUaHCpB","01Kw3DOOaDHgB3BELRjBBKzBsBTSQ","6sL8wD8BMUcKaPCFQQiBNNTExBvBERSH","w8Eg3EsBLQKZmBpBB","7gB6gFnBShBmBL0BpB2BKYhC0BhCiBHHDVoB5B0BbGUOAAdeACPdNA5BqBLY3BWKgBP","lCsgFkCwBASkByBiBTATiBOQQDOXDWoBOAAeiBIQeqBAImCdAIwBpBZtBjDvB3BtCfdnBTSlBZPMd1BqBK","wpD0-EPiB7B9BGJ-BH","i2Km7DxCUDPkBhCOAAe","v8BgiF3BLFFoBlBYBWc","9pCkgFMafYxCUKPUBK5B","mpKk-DAqBZQJjBTHCPYKIf","6wHgvEWUJgBZYzBLCnBOBCT","25GwzEc-BNCbsB_BjBiBlC","0hH20EyBHIwByBaIanBaDUhBPJMNpCZAQpBVDpBgBfBWzCyBH","0_HuuE6BCJ-BTZViBLF","wcolFeyBbJjBUAvBUI","q9JskEgBeiBEDYbWCiBLU1BQflBSXJjBKZ","iuGu4E0BOEuCPFTOlBNTtBOPIcKF","woFu-EUmBJc5CiBIzBkBG","5pBioFMuB5DmBFHkBxBOMeJOd","i8B-pFfTGvBgC0B","i1DqnFcLSWkBIZaDmBhCpBLpBGL","20G68EkCKEeZYdH","0fqwFoBDSqBC8BddjBMdPLXjBWPnBkBJDTnBTkBnBBjCekCoBkB","o2B2rFAkBTOAnBxBMNJmBX","2yJoxE3BRkBlBMfcOCO","okH--EJ8B_BAD3BwBf","6agwFEgBdFZmBVJbKBPWNNlBecyBd","ymBsxFmBuCDOzBSAKpBJXbSpBWHYSIHHnBjBJaxBkBqB","-hL0lEwCHnB6ClBf","urHmgFZMnBnBoBTsBD","gXuyFyBMMiB9B6BjBNHbOZeJ","luCqyFOUf6BEyBbILDGjBNJJ7B","mmJw5E3BMXtBmBXsBDJY","gI21FyBCIOSHCYTGASMKoBLUKNoBxBQ","muHkjFOWyBbwBqBE4BpCQhCNZ9BcNDT","q9E-tFiBEgBkDXRFxBP4CRvBpBLJbKT","4bo2FW8BVAFUdKpBJHvBOTkBSIZ","6nB42FFaTAAKRXCjBUC","k0Bs3FvBhBOTqBUKa","m9B62FNUrBHTUdbGxB4BB","qnCq3FKwBVEPfjBMPnByBd","00KozEvBWZZMpBgCa","2oLiuEYIHgB_BsBeUbIbVNQVDhBSerBHzBqDPEf","qkBg6FT0BNRdAFTKT","gxIwjFvBTCdYPeCUUCW","0hLuwEiBFEOTMQkBPK1BXCNeD","m0GktFwBCBoBJWdFNMPvB","6-H4mFbsBrBpB","q9J07EZuBVKLmBhBOXpBET4BxBSOcX","65E22FgCeSRJoBnCI","syH8sFCKaND8B3BUdJLXgBABrB","quCs-FkC4G-CsFXdhCFANcFDdZRBdXVD1CvBgBhBABWHLDhCYcGdiBZfpC","2LohGewBzBIEORINROJAnBOK","sOwiG2BEUsBbMpBjB","29GyyFIkCxBeXhBE1BeGUX","62JolFxBAKVVdUTcE","qpCwiGMiBUfOODaiBNKajDKJRjBRWd","svIytFQDiBiBSVSQUN2BKf8BdB5BZFRJGGsBYGGecWZmB_DKhBLhBXERsBAR5BSCQbUkBODiB1BPPApB","g2F26FUaUAEoBRMjCBGlBMG","mYgnGdKCoB5BTKdYN","2pF0-FSmBedMGLefQlBVFXSG","0kH05FXerBWRbXWLFKfeJWMQRPpBsBE","8qK2kF0BBHgCPGzBL","2rC4nGSyBrBHBhB","ulFwgGgCSZ4B_BRDHMBXbRIKN","-pIozFeaYPCyBZY5BA","ojJ4tDHgBYQSuBELYQEmBToBjBOFJAKhB1BdLVjBIfWG","o2ByqGecWTcBYePKHTTYFuBtDFhBqBPxBeD-BjBQSWLdR","yzHu7FZZERyBLAY","4wKgrFtBAOpCYE","q9F4jG6BFGyBTMDedFRbtBDSfgBZ","ggKwvFNGBgBdGXPLnB0BlB","65BivGeIoBJcwBvCqBXd","ulC6vGqBWLqCjCXGddKdHOdeI","02G8iGOepBSfbOXYH","26C0xGzBmBNCiB5BBhB","vQ00GZWLTZBBV-BhBKK","22FmqGBQVDNOJLXUJrBaH","g6C4yGiCBYUnB8BtBH","68GioGdHNboBXqBWJc","iwCm1GR8BiCaoBwBVCpBgBhBjCVIJ3BdHqBvB","8mJk7FPqBZPTOHHDTkChB","6vJ27FRa9BPyBvCcY","08C22GpCiBBNWHU7B6BG","6gDo1GkB4CsBQnBoBfHA3BnBLCpB","wwHqlGeWcIJUjCCLb","2jB-3G8BgCMTDbUDa0DtBE1BxC","4rBw4GkBSIJOUJS1BF","-vBy6GlBKFNUhBAfkBe","q7FiuGmBFScpBsBpB7BbAcT","ggCm5GGYJETVjBWFPMrB","ipHsqGsBVOcoBZUkBQpBYKMYPCEUNCRiB5BIjBhBbEX3B","msB07GSwBVMTPB2B7BzB2BFPnBWCGL","0uIqkGTmBtBOOzB","_Xs9GWaGoBVJhBeXfxBSH5BwCHAbmBA","qnD25G0BqBFQRaVDJnBNCXxB","ogKm-FnBNOrBqBeEM","siHgxGoBJN-BbOlBDDdQzB","osC4hHEekBCCQNDlBcNiBxBIPdWAWVLnBIRgBL","ozHuwGoBMUoBTMbDRvB","itDkgHkBMuCHkBOEShBgCfPjBMHTlBF","88DwgHpBKLjBoBL","y2K6_FWSJW_BFIf","urO6iFVQpBTApBeNDHiBK","ooC-kHtCwBKwBVCATlBMHnBIVIUEbIImDnB","y-J-mGrBCFjBWTmBY","7O2oHtBEGXoBrB","45CslHjB0BtBZiBlB","0gDulHCYaRUaVgBjBRJnBMnBeB","6wQgrEEIYRYWAiBXezBNFNaP","wxCsnHDmCVQ_BKRTZKLHMxBkBIDUoCzB","mvD8lHoBAMkBPHLebMZlBGT","62K8lGjBdFVML0BB","s2CioHvB-BdREdeV","0yD-lHqCOMoBOI8BNnBoC1BPZGpBd","ooOipFcgDJUZMf5CfPK_CkBccE","s7Pu1E4BFRoCbFRlB","wiOqqFrCmB6CnD","umI21GsBGRoBpBA","8oPw-EkBGRqCZDXnB","2oCwsHQmBxBSTLNfQKYf","w3DqpHCKcJSaFUPCDehBKNjB","wtGqgHKSeDGyBPHZgBrBGRtCiBaFlB","4xH47GYOFUjBYdHHXkBF","8gC2xHlBlBNtBUnBKmCgCU","ulO-rF6BiDX4BjBNLXBpBYZDPdGIf","uuL4mG_BFLvBeN","6zO4oFwBEKmCP6B7BINvB","q8NkxFBsBhBMDrBRHAT","goJo3GOwBZiBPERPApBQR","i2J60GoBDiBcfsBjBKjBjBcL","2yL8nGUmB3BFJnB","ojH4lH3BRAV8BVQwB","0zGsoHxBHkB3ByBaES","gkD6xHsCDCMvBqBhBT","m8Ik9GvBMDlC-BK","3Lw2HXebddGAPoBL","mtHykH0BqBBe9BARzBgBJ","6xPkoFfDPVkBdWW","qhQkkFRBbfqBXQEKa","4sL6tGCKkBHYMlBYHoBBTdX","hJi5HMOL0BnBCAQaBrBQdvCoCE","4uJ47GoBiBXWfCboBZ1BQb","qrOi3FbJRlByBP","5R66HhByBdBVZANuBHed","uvQ-_EYsBhCcLVcfgBA","otK04GGuBvBGfJkBvB","9gB29HLQnCHpB9ByBqB","rcu9HEUPDP2BIePmBvBZDXiBVJlBlBUYnBcBYZ","yqN8iGeHEUA0BLOGoBRabCbbVBHzBgBdNZaAGT","y9H4qHnBNKT2BJDe","ixN4jGVPJhBRAKP6BG","68Ew2HnBgCiBaDS3BYZ5BIf","6gF04HUJkBsBiBhBSSByBtBELlBpBNXWIIVkBzBHCTuBjBBZWTRfWE","ujO28FiBiBMHEYhBYFkBPIfhBfBKrB","yuImoH8CEsCuCOmBYVMGL-BlCmClCQFejBjBuCZWjBhBZLlBPJlBMGkBzCrCE9BYuBkBFaOUL","g5Q6iFiBWGarBkBPDXrB","w6D49HeFYSLiBbGZPJlBOL","soFo6HkBHWgBbFzBQJbXRGTyBK","-9Cy_HcuB3BeJhB","w0MivG9BHgD1BCU","kpQ2rFQuBlBqB5BRefDdUJ","qjIuwHUNMInB6BhBOXFR3BuChB","stHyzH6BHJkBQsBnBDFnBTM","opNurGiBcRDpBWZoBPCP5BiCF","gnG25HiBaKZeUoBCnB8B","82MozGZcvBKDYtCqBCbmBP5BZqBReK0BXILRjBeH","knF2_HBoBvBDFRQBMd","yvMg5GuBBYZmBJ2B6BsBLiBMAepDoCxDNJHIfdVBpBpBnBkBI","hO8sIRHT9BoBU","i8Hy3HVyBjBUXPAnBSV","9e0rId0BTJRfCT8BH","49QysFAsBVINPRSJHHRkBNDJ","q6IozHaMaaHWhBMrBN","gwEioInB4CZcNBLnBeBNtCmBKD1B","wmN41Ge8BjBkBXlBG9B","2kP-kGY4BdiBPDCPNEAgBiBoBUF7BgETITJnB9BjCMgBjBWIgBPORTNTQGhBiBBKfcFSvBHf","i8M86GmBJWYFuBXYvBfYhB","0qLurHLAd_B-BD","grNq7GDtCkBDB0B","6wEsuJxBZI7CQU","q8L0lIAXgCpBQGboB","4iMuiIUiBN6BrBKlBsCXC2BtDNddOIhBkBDOM","8pEyrJkBM5BiCVEpBdBPYE","y-Ii5IOMFOhBPxBcIxBaXiBF","0vI2-ITChBrBQXYISa","0iR64G4CHAciBsBDMbL9BMhCTuBZ","4mE0zJT6BVGGfRd","85LouI2BDGUkBAGcpDYBZfhBYT","m1Q6jHTdBjByBa","qpJkhJgBEQgBoBIhBmBjBhB","oiMswIUDkCORabN7BULX","oqMovIyBhBwBOPkBbQvCADxB","-jEi6JBWjBWCoBjBAHLUlCeAKR","63L-zIqCWHStBYRsBTGSmBLWJETb1BbpBAMN2BDsBxBJJpCOXnBKJ2BG","0rJmkJYiChBMfrBNIOdmBI","20MqxIVDDZkBnBIE","woQ4tHqBJMmBROrBCL5B","ukJuoJwBBAObMCyBbN","qjI8wJO4C_BAiB7C2BxBSA","-zDqjK0BCCKPKDgBRJlBiBEoBbnBlBOAPoBRafKjC","67DqhKbgCKBnB-CJTQ7C","opMs2IeEYalBUnBBIf","84D2iKXWTNbURHiCrBYB","49D6kKmB0BfFCaTOZpBOtBPjCQXc-B","s-L-7IXkBLDnBrBGTiBG","6xJmtJJiBWkBFoBfqBJoBS0BAgCvCvDtBQGT7BHStBHP9BQHbiBfeAMaMBARSGYTgB9BqBCW1B","s5B6sK_BUBtBwBnB","85QizHiBWLiBhBC","y0Mq8IHyBdgBPlBeNGjB","8tPslIQICgBrBsBFRPEZbchDoBS","63BswKRiCVUPhBaNAzC","y8L8jJa0BiBMPkBZJXd","6mMoiJwBBwEhBXmBjCwBjBLFTlCG","unNs7IWYpCCDsBWUhBWzBdjBKFPsBZFTiBC","mlO61IlBHRxBiCC","szD-xKFnBIxBaaHUMc","o_Nw2IaiChCBY5B","kyDsyKSiBmBINgCrBmCHgClBPBrBxBRHPWJRdGXYbuBFa3CQS","msDuyKcwBYKNUawBRMjC1DBR","ulCm6KjBJenBYIIU","qxC8gL1BdEdWTgB4B","06MuwJDOhBDjBQNJQnB","80D2gLoByBqBMCiBjBL1BpCLxBOA","ymMm6JJkBjBCBgBPzBwBV","2vRioIkBIMNuBWkBHJuBfFPiB_BMPRCpB","oiNs2JhBXAVkBTQwB","urO8pJsDgBgBnBmBHEPWEMc7BoBBiBYQpBIzBTtBiCzBtBUjBSF","qpR-sIkBBEQnBoCvBiBfmCXD5CmChCuDW5CeXLlBaTGhBuBG8BpByBlDeC","lyBqqLIgBNYiBYa8BlBoBHpBVQpCCFzBARoBTDXRF","xmCgrLkCOoCVSQHQjCaPaxBhBFMPLFnC","uE8rL8CQOiBfqBRFENRBfOPesBKSZiB8BoCaEQNK9BHAWcKESPKpCxBnCKMhDlBQ9B5BBRqBLYnBYK","qkNg4JkBaWsBTuBNJKhBhCrBFR","l7C4rLDeTQBoBfVfKCfjCLJPAP8CO","kgPkqJCqBdDb_BaB","qWivLqBH_B4CJXQJ","1wDyrL6BWRsBOcdT3BQCRgBTlBVAT","6sMsgKmBAGUNatBC","_kEgrLCOXBLoBZQXLEdvBNOTWBcmBYHKT","wyNi5JQKkBqDPEHsBLCBrBLDM3BVNElBflBmBJ","iL4wLuB4BaJQKQoBXAZdXAZjBVGBZ","2tNk7JoBJQaODYanBDFQLHhBUTdxBVUnB","pmFwtLBrBmD3BNwB","sTizLmBSrB2CBhC","wpPusJWNcqB_BA_BZUhBea","niFotL4BQG0BHWnBSVerBJfMdLfxBJEBsBfRBtBgBESRBKYCGckBAAhBYCMnBeC","l8EuuLuBDDyBVVhCONfELmBGAJ","2tPosJ4BQiBaSgBPCxCtBpBB","1a02LKiBjBmBFHfSAdQACnBYK","wkSwxIgBuBlBGP6BnBKYjC","p8Dm1LVPCtBwBEDuB","t4Bm4LzCKPrB8BF2BU","yPs4L4CAjFuCVbORgCG","vqEs2LZLVjBSjBkBqBGgB","47MmnKHQSmBLoBZGQwChB1BOrCNRjByBhBZedwBHOf","hsCg5LI4BXkBjBNNbQVFnBQT","iqOo8JJyBhCaFeRWJFP3BqBBWPmBnC","42PsyJ2BEMSbUfhBjBIff2BhB","3uBo8LgBiBZwBTxB","rwF-0LaaJU3CTEV","ujOghKEKsBVQgBPDJGSCbchBFLT","poDu-LVDVdBbyBHU0B","mkQy0JZFE1BgBEUU","x3DqgMZHJtBKHQAGUwBO","h8BwrMTbOXYBKIFiB","x9D0qM5BhBYXeHYMCuB","l3CuxMhCXSnBQAIqBYI","gkK6zLuBIFQvBcWOLWlCEDnBmBJMd","lhCg0MVqBdGJzBWR","trBm3MfPNtBiCCGmB","g-K60LAuB1CNGL","tay9MxBBEViBNMXIO","q3Q8nKekBLsBhCqBFNajBVNOjB","mtLy6LKelCCCVUGwBzB","7iDilNpCXMlBaNgCS","8S4mNkBoBjCwBJuBvBMR_CIZ","prDsnN5BHHXuBBkBQ","8yQ03KCK0BXQOfiCdQLN","l9EylNRKfNJdYdiBEMe","r2D-vNCNiCpBkBCpBqB","vb0yNOuBZJVIZnBIdSJ","Lk_NwBGuCgEdUTDhBtC5B1B","psBshOTAAfYXaa","0-S-3KSwBpBeDSRFLZPGHaZFM3B8BPSpBHT0BHFiB","4TmiO8BCDetBE","kWkiOkDuCjBiB3BzB","9oFu7NQMUsBlBsBtBpCcZ","24Su8KLmCbBHaPGG_B","29S27KUYNQJFJYRDHRVKO1B","_X6nOjBLLdeJeM","u4S6_KIsBfJXeE1B","mzS0mLTTBjCkBa","wa4rOG4BFMlBPVtBiBhB","m2SulLLmBIKYVauB3BBfgBfJOZoBLRnBWJET","uV46CAQoBALwBVHblC","wkM0lBkBFoBuBhB4CqB0BDuBV0BjBOaOCYzCBS3CeCbrBhBTF1BXdCTkCqBNvBSLYKCP","1_Bo9CagC5BV9BEWVAXcHIT","2YogDuBFBafiBLAAlBVd","hvBwjDsB-BtBYPROHIvBLAPmBPPBhBQL","vwB-lD3B6B9BI9B2Be_CYMETUUkBFMVOKcV","64C6mDRyBGuCVHjBYzBJadVhBEPqBIoBVPvBOSKDCjB","6UkwDR8BZWPFFjBUBIRFJVMIbaSWX","o1DitDgBCE4BXACKMcSChB-BrBARlBZWVRZCXlBNCNpBdGQhBqBTYuBaJMfcWOFKnBWB","wd-0DOAcmBWAA6B5CRCeOAmC2CMRFdOKAYLsBVRTUbKNJPOB4BkBkCjBdNOIuBTFDcbbKfXlBZAC6BrB5BnBApBoBFoBHAvBvBjBOfrBjBANvBfJJQQYbUMmBLUHFF7BvBfIPkBMIXsBLDTjBXOhCYMUHcUASgBJgBcOoBaT4BmBSFDsBOBGtB0BO0BFTnBVHAdoBLbtCUKIeiBIQoBaJFnBnC9BNrBSEYVWMEjBYT","srBw5DuBIKdUKXsBjBMcYiBVIQ9BmBPwBhBZlBSGdVTJzBLECZYXOKTeImBcxBSgBeDNbM1BOE","mP2jE0BGCQVOeWBcTKrBERNUrBAZNKDJ","YmlEQUiBTFe3BoBpBTbnBwBE","-JkpEc6CWeHUNThBAHTnBDGmDiBCeUNIBsBhBNIyBXvBCpBPALUbKhBJVmCNdbJ3ByBhBJCPqChBWbbxBO7BwBUqBJU1BhBXCRgBSkBdcKAwBYHKVLjB","xV8sEtBaAScUUwCcFIWxBcpB1BQhBHtBTKG8BbBbxBqBHWtCOdWJIdUuB","0UsrEOOaFKSNIR8BXTUxB","k0H8yEUcGTKONIAoBzBLU1B","6qB4vFWccAAUWBQeqBSpB8BhBPJ7BLeJFA1BpBMP7B","4gEssFqBbcWcAKWJiBSWjBd1CIyBbJFtCCZOAjBWpBuBY","u0Hq8EqBHSSHgBbOAnBTC","iuB67FIiBuCdQScPMSJkBqBTsBIsBcFSjCeZXdCFLVMbJxBWXTEhBb1BXaJDCRcHEP","y4BogGM2DdbPGCjBZGTpBOnB","2sB0nGV4B7BvBsBV","6zC-qGmF2EDONIvBhBXeDyBbKXZoBxC1BjB","ytBkwGkBBHUjDgBLnBQlBc4BWNHvBYO","-zBq3GoBuCUCIQqBSoBCILuBmBkBLmBcJWxBQDOWQeHCyBaHoBQYceBNqBsBVmBSOTVjBENkCcBQjDiDZAKZSETVfGToBvB5BjBgBD1BQJbPrBgBCoBlBbjBoBGMgBDQeqBpBGwBaCYwBNeQQqCJKoBYJyBacdMaSCLmCjBHMdVJHT5BqBYeVe3Bf1CaVPkBVATWKOVRRZKiBxBNJzBWX1BWZTPZBS8BHUQSNWHdHKVJBRXaVfTBIbcDAR1BdD_BQJRnBTNFyBVHlBUNJLOCiBjBYxCpBNjClB9BKNyBkCeU0BImBJRlCjBaGrBOBWnBPbVEG1BcOINQIqBdUcKnBYgCWYCeeBAUmBmBSNIfpBLBLWHJlBbTVed5BPA7BtC","q8Hu3GhBQduBrCCGvBiDJc1B","85DqrHqBDYKUNWIDeSenCapBb_BCKb","66Ns9FcoBkBJSkBeKAMTNtDWNRhBIVLnCWI1B4BfClB","klF87HQJOIUmBbWZHhBOIOoBMVoCXRGlBJhBLFLalBUlChBEdYIiBhBcwBOnCaSUX","qwLksIQBEUXeiBqB3BPQDPbMVMA","4hL2-IZRGlBPrBMXqB0D","spC2lKoBoBQ-B0BFGaRKpCPNkBPGTlCWdTR3BoBHZfPuBEUb","k-C0jLsBUoBJKcJkBnD3B","l8EwpL2BOYJYxBoCkBqDMMYaXciCXG3BtBPgBXLZcF8B3BGBrBZTPIF-BZNBnB3BFMqBvBGKdNbNNdGRVTKHzBXLRmBtBJ0B5BsCdyBY","n_D82LfRGlBkBViBqBRc","hkFo1LD0BXMDQnBvBVlCc2BaNMf","qOwqM6CgC8BJMMLeOgB0DmBGevCIhBPxBKVcLnBOrBRTWAQXPJhCURnBPIP-BfTBvCXJAnBPRYVGnBYU","sX2_MMMJgBdkBRXYLChB","-nSqrJ0BgBMNWIoCsCoBDCegCgBISqBZUEJYRDjBYcqBAMTKGUcIBUrBMAyCmBmCgBTGYfWBSuBGAoBkBwBeDcrBbAOPTXgCXe0CUGEkBLOmBwCdqBSwBQFKctBSQmBdWsBwBaAPgBhCBCWVTPiByBkCKTN3BQPIICsBc2BJOzBIHhBVTPkBNCMpBVjBQDAVZLBgBHBjB3BgCjBmBnCN1B7F3HF7CjBnCY9C7BhCBfjBvChDzBfQFhBjBFBTNG","0zSsuKqBoBIcjBFI4BKALmBgBOuBTLsBfkB4BkBHW4B4BxBMBSIGQPiBUFe_ByBb8BiB6BjBWSiBFcTDDUZGJLPGPlBZOM3DOBFxBpB_BmChBExCSLXjBBhBoBGLfdGrBvCSfTVFfmBGDrC2BKAK","w1G2qCSiBNCHoBbPHvB","u9BymDcyCETmB2CCKbCQmB5CPATGKOJEjBBTRBSnBPlC","osBowDaBSdIMhC4CYuCNaGUkBEcqBCQVJTU9BbfKdboB7BYBIVLlBrBFexBlBHNKCuCTU1BHPpCcjBMCCmBoBJElCCeoBAMxB","vKsxDEiBTTiB0EUKInBYImBbGUkBOoBRsBzBYJOcPH7B4BSemBAKqBWEKXYAImBYfSCiBmBwBUKFPfGT0BAKKFQhBEUciBJIOhBaOUaJITaUqBxBoCTZWaIHQMclBuBeWcLIkBpBBZgBGUPSVXSfHxBNAL8BG6B_BhCZcbdTAOwBHWJBXbB_BfPHbTATnBpBFTkBVGFgBbfmBxBRE9BdFwCdHvBWRJHOnBTPoBDpBNHlBsBCsBNAJWFuBYWMTmBJEUwBeHQnBFlC6BCzCjBDlBxBLBhByBNdtBgBVLA7BRKH6BPKAlBWxBNxB9BKUeNmBGoBvBmBXbfBAPIfmCJb5B3B6BTnBVCFLnBcvBdW7BcRaAkBvBFTRAfcCbNJOpBKUOBGlBlCbbdTUGuCnB_BThCwBqBOTYDuBsBPhB6CaOxBOMOTFxB2BHaVWMcJqCmCUJCRMAAcMEefqBBMROKkBpB","wwIo4CSYZMISLgBVEDMVFHhBedFR","yyB81DYkBnBsB3BRHTuBfOK","yhBw8DOUYFSYAlBUTUccdIwBeJSUGnBcUQwBZFTOb0BjBbnBeHU9BHbvBiBSOJBZb1BhBZGjBaD","w-F4zDwBEWYQyB_BwB5BLHmBLZVHCnBkB1B","hvBgiEWJoBMUeyBHmBEKQeHMKNe7C4CCauCVAiBVKVwBNAd6BjBHCaaWNcZNbeHfSXChBzBZpBUVDR7BC5BpBLTdhBJMPkBITfZDKR8B6BkBEMtBqBaUlBtBhCCnBOB","3Q4nEJqCTThCqBlC1BBd4BJaiCOEELRTMpBiCrB","jb8nE0BGAyBVMAQoB8BTebJjBIhBnBGPeBiBdAPhBN","iQktER0BgBVgBBQbKCcmEQduB8BFeW6BboBcYCiBxBUbHGlCTU7BQXNlBYfNAkBjBPcdV3CqBJAPhBD3BehBtBEzByBxBwBJkBiDOJdjCOdpBTIdyBT","6c6yELkCbeOeWKAdUSY6C3BTbCAIlBRTKT8BLJKfZjBBdhBKNTAJUKHnBuBFEXqBciBbANXADjB8BK","xjC4yEV6BrBcNTQxBWCIT","ktB00ECgDSuCXJtBaXDTbIzBgBRSxBWIDZ","vwBg5EsBHFatBqBOoBbJGoBjBVWxBDbZEJZSGiBf","wtB07EcIkBiDwC-CqBYsCyCqCSyCqBAS3BmB_BULnBYOIfkBIP5B7BYZfTOHVbKHbzCwCVlBBhDPdlBQThB_BHB3CsBSaTDpBbzBAhBKB","gTsmFWmBkBJwBKIJImByBTIyBUAIScdagBDmBcBITcJ6BUNcdHZoBdJzCgBaYRiB5BHHnB3BhBVahBDPYlCUAKpCJdIfkBlBHLXxBJAJbUlBFLIQiBiBOBSfkCpBed9FoBFJhCUlBsBDOSYCAPbNLrBcAoBrBgCceAYRSS4BAwBjC","rvBmoFwBgBL4B5DD_BgChBANavBFjBoBDLbCRqBGuBfNhBcDJjBBTSDkBnBrBBzCPPrBSNZCNUKIR0BROd6BGmBiBYDZpBgCPGrCwBEoBkBoBdGRSyBeAWROKWbUUQdSK","69B8pFuD6CiD4BwBSaRqBwBBagBCiF6LLCTpBdTxBYDlCpBHRdOdsBAPTKrCNLfETVD8BRNCjBrBZBTNAIlCNTRH5BWCoBlCiBMxBcIBxBcPtBzBjBHjBvBjBH","9lCqvFUCHSOgBcKBoBeRiBKKlBICSSFUUAGegBDgBiBRKDLLWnBCPLRMJyBdC3BiCgCALWnBOPmBfCXcDrBNLMNH_B0BbmBvBwBPMZ7Cb7BaHUTTPmBzBIDKXRLrBgElBEXJLvBSGfajBiBBUjB","1M0oGwBeFgCe-BZYAeRlCfAFjC","wgLojFcWsBJkBILqCNDRuBNXMfzBBBJLOrBAEnCMN","slCo3GAKgBDGYVKSSuCNeSFSlBNBKmBqD7BEjDpDP5B","yzBgkHqB6BbgBWKKmBsBIgBmCYSmBlBLiCvBZLQvErFIvBOKILHRdKIZ","glCkuHUeRHHa_BSBnBOd","g_D0oH0J4D2BiBgK0C6BYMoBMbuDqCdEXVxBNHSYgBYICSZcLqBNCKmBlBlBAvBXTGRvBkBXAWkCdY1BPMhC3DaPzBsBPeICZkBBFLbTpBB7BQXRFnCnBNfQtDLTjC5CGZlBUdb3BZSO6CbWxBFVlBkBlBdZKZJdWD","ysC4vHWIyBlBQEFgBVAIedThBA9BWIUnBrBATQNgCT","i4C2wHsBGKyBmBIKQyBJamBmBIUduBQsBVYSRmC7CNQauBACUYSbqBQeTCHSmBcoCJNhBgBIjB5BQJK7BPlB0BGExBSEFsBOQ8BJLeKerBgBGYSEAS9BiCEmCoDbBYvBUMcgBQ4BTCUOAuBNRiBXcVCFUXHFKhC5BFMZCtBnBrBIvBvBdCNUhCYT5BtBLlChCvBKLczCXCsBXDCrBZpCnB_BhBVFlB1BxCQZImBkBVCKWANmBM-BYOgB-BEvC-DRTvBVRGxBdQSlBHtB","muM-hGMwBUPkBWwBVUuBaMSkBYQMXSGHgBOwBKrBMBgBUkBJQaOf-BY-CnBMAKoBgBzBwBTqBGqBsBSCHbMCYmCrBM1BLnDiC3BRyDXFjBhDiBvCJlGoChBrBrBUIbMBZV3CR7ClBXnBYvBF1CKM","wqM8_FeIgBkBTYcYD8BZoBEYbClC-BlBFxDeBdVFPnBSLOtBWGDlB0BUEQY5BqBpBQcSAoChBTtBPF","6_LonG4BkBGpBKBeeCiBZM9BdhDBDP","g5DixHSaoBQCOhBmBZbXGNadnBEZOVgBS","u5Es8H2BmBKcnB2BJLlBYZZ7BACvBXEIjCOCG4BOBDvBaDuBkBMJRvBYB","i_Em8HN8BROF6CMAc_BgBESqBqBdgBMSSNoBXOZHrBQZfXDEoBlBLboBpDjBJLejBPNwBCqC3CDnB","yqF29HeNQMDmBSWkCCyBiBDQlBUOasCYZgBGKoBDDoBlBECOYEKcoBGDOXIIQJuB4BMLgB5BhBDlBrBtBbOfHCWgBOBqBwBOactFORDGXsBLDHtBZPkBRHetCVbAoBLHR5BST2CBByBYJQzBUNGakBALpBfNETpBPRWVDNgBZOpBJbMFvBJTNCLbBTQBPjCUjBoBHChB","0Y4zMboEbNHMJFIjBnBCKVuBTM_CUmB","h-Dk6CRLbnCgCuB","tsEy8COuBlBQPVSjB","vhDihDGgBXNAmBZWdHgBtBMAKlBcH","x9D6iDGUUAKkCNGLiBlBfIZRZ","vwDyoDhBsBfLDdebLdoBS","pvC61DQ8BkBCemCTAfpBjBBJbIfbAMX","hjE0yDSgBWCCoBPSZBKnBPjB","xvD80DYqBebEQPUBqBlBQXTYb","_nD62DOiBdKzB4BZVtBiCnBfRwBnBNJvBMROwBWlBWHCdkBKUPiBWUPMnBSG","l1Cs-DOCKYY2CmBNW5BGmBOTMKmBbBKWC1BsCtBWLiBbIeeCUpBLXaRHahDZnBPlCffWvBQG","zoDu9DKyBmBAKOPSrBNRKDX","r3D-kEffGNmBLRpBWQQwB","__CwkEaWHcTMlBDJzB0BjB","5sDqvEBqBVMpBHDxB","tkDy4EGPQBDZpBPELoBFAHuBCeWjB0B","9gDs3E0BCOcjBIXwBaMAMbkBnBQXnB-B1BGbbN","9zEwzEcWcLDoBZGjBVDd","3vCy9EuBwCRwCjBMxBb-BrCDbPIhBfYjCWM","j2Dq7EQSWAqBfQQLwDVIDd5BQDfOZdzBKlBOAGU","57E46EaYBaXOpBDO5B","zvD6_EOMsBHAYxBedT","x7Es9EMsBSABOtBe9BZYrB","77C-jFwBqBFQXCZkBZCNVIXRZkBE","1xCykFqBGDY9BmBBcdcBoBLLGRdaFbbBE5BUAYbyBF","3kE-lFEarBUPFElB","3rDuoFYuBeBDiBlCUPLEvBUD","nwDipFQauBIVYdCTpB","_7EonFgBYKHCabYrBCNrB","75E0qFsBkBCSPI1BtB","jyCywFYkDjBXbKpBf6BxB","h4E0wFQEDsDNLbWHNrBSVFZpBO7BUY2BhBOoBKCDR","zwE8zFlBoBnBGV_BITqCc","x8E02FlByBTLDnBgBCUR","h6EwiGagBPclCgBItCoBA","lwEiuGCwBdGZTKd4BrBMO","74E2vGpB2BTLXIIjC","_0EqxG2BOOWRcTVtBcVNMrB","x-E6yGYyCTdTBAKYYEuBJURfPmBRBTbTFGdUHPrBgBzB","t3Es1GTIS0BlBGJ7BYHKb","_-Ew5GViBjBMfLFTSbWFCOWEAbYR","z6CuvDmBLrBuCPDIRRpBOR","xjDusFqB8BDejBENRPiBe-BHShBMrBZnBONQKcjCxBFjBMQQFmBxByBOIVNReHEjCce","zoDw1EMoBqBJQgCtBsC1BRBqBaFiBMIJkBsBEJOKkBRJoBcMMUMBOtBacC2BkBCPmBSoBfBFeeCI8BHuCXISqBDkCgCEmBZFLpCQCNsCdKeOEVcsBkCkBFYbLzBmDfHiBVFY8B0BPGKlB4BvBfPKI0COQuBNmBwByBMXuC7BIoBqClBacesBRmBGQ4B6BFUjBoBXoCLU8BhBUCmBcDINaKSbWUyBP0BCP0BrBMDoB7BbnBAjBUJoBWCDI1BCYRNb1BCFRzBPGRLBdMuBmBxBINUtBhBUVVXxBPNdXHPWZJbnBzDJSvBP3BbVlBWhENPpBOXiBJEUWHiBQqB9BDflBQbbCfoBrBFP1BNBvDbfDdTJK7BVAASfGXepBnCbINTXwBKanB4BnBRLlBCVkCjBLJXQNHLfNAFd6BFJwB6BTChBTTmBlBzB1BMhBXOAJVBBxBkBPJxBmBlBV1BQ1BUW","1gE8pF5BYBmBVIOZFTpBGB7BiER","rkDipDIwCIYYIBUgBqBBauBQ4BZQgBSDCZQKLeC8BULEjBmB0BlCYUsCQQcHEUoBKAW5BNBJnBCNZzBfhBBdaZbJaTIJoBOMMHawBlCaMgCLYMeUCJQRHI-BRqCRMnBlIMMQlBsBHORhC1BQbAvChBLP7B-BEDTpBLDnBqBjBMepBGMecHUWUHZjD1BKIhBLnBWHDnB4BP","riEgqDKyCaSDjBQYpCyFLANVQpBhCVXfOxEaHBgBSKGnBQqBaWM7B","xkDwkEUCOmBYOXmBqBLPcE2BbAzB2BMWPmBrBQUqBJmBXSGoBUZMWdqBAgBhCOHlCOCKnBcPYlBTlD0BhBgBjCRnBE9EUU","7xEg0GEgBTwBdBPcUyBAoBTTPIBeOKZmBxCHI_BsBJBTVLTmBlBGNBBNaNMlBcMMRWhD0Cf","l2FuzLX8BlBNhBaRBGTwBjB","7iHk6LK2BjBOKZrBXwBrCaPUuB","tsHi5LAkBcagDqBYBX0BBpBJDxEOPFFbdMbJEdqBPOlBYVMD","14GggMVNAf4BIHe","lwHk9LBMZEdkBVEZoB1BnBdBDpBZpBRDJcNAdtBeKWZwBWMWiBGeHkBf","9jHqiMXeJjBdMJXmBb","prH8hMeEQ4BrBCpBtBEdiBD","zpGytMB9BeFcORqB","3lHo2MmBgCpBOZvB","zzHs7NlBYRrBUZ","x7FmzLuBkBDgBfFMlBPDDqBPLhBQvBLJQHFiB5BiBHoBY","7kGs0LAqBZkB5BEhBsBJTM5BjBF2CnBtBkBgBOUnBSC4BvBWBLc","91FixCGgCxBYTVS5BdDaNeMHxByBN","hnG02CsBQBO5BSLL","pnFyqDtBRLVuCjCBmC","n8FirDPuBfJrBKMlBePSd","zkF06DesBJSrCMKXqBP","htGu6DU0BKdYDJgBTMGmBb6CVGJkBZUPGXRrBcbLFfQjBlBSCVKGEPnBhBBVcMCnBUP6BJEUKROMUjCYYRBAaIOMHIiCInCdvB8BgBLdlBV","hqGmpEdZQZoBYFW","xpF2wEHxBCTwBQNmB","j4FquE2BQAO1Be","h5FuzEOoCPKJVjBEH7BoBO","3xGu5E0BAFmBjBG","5rFmiFEccEUWTmBgBRKQKoBPYAmCjBGZVlBqCXThBYV5BG1BbOHHO5BeGWdDTYXGzB","5wGipFGacEMa5BaNdhBPOZ","trFyjGaIfQfhBwBrBEgBTG","t0Gy-FiBGcgBNarBIVLAhBMM","5iFmmGUgC5BF9BgBNLBnB0CTQb","ptFgpGtCcTFElBUJmBaeZ","v6F0rGI8BpBGlBPGT","xrGmtGgBiBhBkBhBjB","zrF22GlBpBENiBNcY","t9Fw2GYqBbNhBaLvC8BD","_4F0hHSmBDsBbXBxB","5kGgoHzBFLVClC2BY","vjGipHT8BtBROvBWGIL","9jGy1HXfUZYUEe","50G81HvBDPZUjBuBa","7wG6hIlBTwBhBSM","v9GikJXtBiBTWwB","5kHsqJPlBsBnBGW","joGg9DWgBYPGKBUTLNwB1BREd","9mGksFHmCLObAnBZajBuBZHZ","7iG-6GmCZbsC_BCnBjD","h7GwlJqCuCBjBkCuB3BJJUlBBFNZGBdgBFdNLV","iqG6KSceNIWTkC1BjD","2pIoEpBJSnCiBe","lYqcBIaCHeMJUIClBaoB7BwBZAP7BAT","6hE8WQmBgBNDeQmBTADMZRNEQkBfTpBBALYJIxBUI","xI0eUoBRRHIQ0BjBGOdFlB","40B0dceSBAeLKZJNkBPEbvBWA","_CifEaN6BlBRBRIfQUAhB","y9D8aM-BvBDPRAfWX","67E2XqBSLgBxBXDT","ib8gBM6BZezBjCERuBL","mrLlOTjBStBiBCCgB","4sGyRYsBLiBQiCTEBTRMXgCpB_BkBXClCmBP","lS4iBEHWgBDwBhBPXYZlBOdMKOJZ7BWI","qmF8XUOV4BPIL3B","pG-iBaAGUSAOetDVWbYJ","gsJqDxBXPf4BLWOKmB","k_MhdD0BnBWHbMDDdXfwBY","mDulBfdiBrBKEI6B","kjOtoB6BPMe9CsBCpC","i5N9kBGOdMuBkBSFuBsBWDGZcayB9BqCDDzBQA8CsCCQfOaiB3C0CfzBzBIPNXmBxBXnBYTNTSVX9BATjBkBUgBVPbTANtC","z-B-jBXkCZAElCOR","2_G4UjBjBElByBW","kvE8dG6BVMf5BCHQS","q-BokBoB6BdQhBXIPSG","jN0mBduBYmCzBAlBnBlBITVAPaJUUoBPMQuBtC","0oB8mBpB0BnBbKTqBTBd","snFyd1BNYpB","8vOlpBcTYMH2B_BHZXZnBMZMD","kxMlUQPSQNiCpCRQjC","guEihB0BgCFyBhBHf1BKTUG","6iKyEbDT3BSDsBoB","u_GuXTkCnBkBUoBCgDbWTVQrBRbK7BS1BSBchBCf","PorBMKoBTImBZoBXHPSlBlCgB5BaU","ioD2lBMkCNH3BiBHTQ1BMFKwBWV","mgE0lBhBJetBUGOiB","onHkYNvBSNiBQEU","qhB4rBrBeIIeRFmBvBFIvC","g1E-kBOkCNuBfcIxBJRzBFDlBSHGZWmBI7B","gCkwBTebnDYfKB","4jJ6PLchBMjBhBDbYPCTgBD","6vCsrBAcsB4BaASfiBmBLmBfEFThBFVd1BgCjBFTpBgBdJnBUAGT","9uByvBpBbcvBsBoBJgB","oiGwgB6BoBOelCBQfHJXOBL","gpDurBNsCfYNFAjCcSMjC","w-EkpBxBhBPb4BZ","o8F2kBHPK1BsBY","2oE8qBtBFLPGdsBO","tgC-wBZYPLLTG_BSD","mxE-pBG8BZCHRhBLBXgBCwBnBAY","kqC8vBsBJEoBnCYV5BWN","ylG2jBqBCa6BZqBeiCpB1BbPRYlBjBepBgBERV","xxBgyBwBgBIkBbmBlBRNvB","6zFypBF9BSLSKAY","1bwzBmB8B5BQVPKnBYeKH","67L1BWEWaBoBbc3BdDN","izC-xBV2BtBSExByBf","xmBi1BPmC1BICdTdWlBaUWd","s3E4vBtBDe5BQE","62GulBuBHa0BFiBnBUTDZzBIfYaIH","mjHsjBSmBRCFuBZARZGZkBJ","6jEoxBiB-CNKrB9BDpB","2_FyqBEYaOB0BdIZdB5B","i_H8hBR3BSDoBW","mnE40B7BKL5BUDWxBkBwB","srGsrBXNJ3BWQwBE","9yBm4BW4BoBbEaRgBSWUJgBoBTgB7BiBhBxBVDBZhBLORYKCdWRZJRxB","gnBg6BUJUKZkBnBPMlB","oiM6CMSeXSUcRISP0BNK9BPZpB","25B-7BlBcDTnBGTlBiBjBSSuBI","yiFizBDyC1BDMVZtBEPsBjB","8nF-wBuCeXyCRlBVWJH","nH69BTFgBlCaKDiB","23FqxBXFNjB6BRBoB","2pK-TU2BNiBbEXxBUPCT","y8KgSTrCyBXBWSQ","qmLkNccD8BxBlBDnB","2xDy4BjB0ChBFWnCiBFEP","wyJqbQNSuBhBBlBpBYP","u5Dq4BqCMCed2BRAvBpB","wvE-3BX2BtBQnBhCMTmBNETqBY","g5N5JGSabJiBcACUtBaQkBhBBVOhB1BMX","4nNlEgBJiBaAcVuBnBAlBZWR","ksJ-eYFDqBhBahB9BqBT","m8HwpBZgBnBFyB7BOG","whOrLSFceRmBNEbV","xtBs_BAmBOK2CZH6BTKMeiCjBOI1B6BEKSLEeZHNIfnBVwBnBXP1ClB7BIRMKOT","2nMqJWHIkC5BJlB1BgBT","29NlIcYFZOFcqBXkBpCFS9B","xU0jCZTYpBccBU","q5GkxBMmBbPOwBJgBtBGnBpBE9B","3XwlCVbIvBSLsBaHoB","44Fu3BC8BhBFNrB","qjOjHoBkBhBWfJ5BMuBbShB","p6BkjCGcOEbmBTTfBLnBUR","_FqnCQiBtBmBCxBNTcvBMA","pLmmCUetBSAJhBeRdATgBU","gtE0hCFaHHPMCUhBHNPBLYCUjB","3nB6nCoBKHeSyBzBxB","ojLydbBhBzBmBJ","8kEwjCsBwBHQdXVEDd","26DmlCUYYTCUYLWIhB4BNEPZdLHhB","q3JqpBhBBG5BUEQgB","y4EijCuBGBYVSBgBlBWRnBed","k9EwjCqCHGwBTMPFXkBtBdLfcvB","o-Fw-BMQiBGZMKSgBLEVcGGyBTSdACcfERbnBDK7B","7sB8rCbwBLbTFANeCST","knKwlByB-BLkBTMzCxBQtB","5yBsuCXMPJiBlBXnBaS","00EgmCcGCeJoBXOjBPJdGTiBG","2uEynCNyBbMTHIxBcIKf","yjL8iBxBFMpBMFQQ","mnD8wC7BpCOjDmC2BDoBRU","48KsjBoBOWT6BQK6BuB4BdOTbrBAHOZXNEjBf","k4F-jCCkCVGHVZEFnBqBGFPKJ","42M0UTKsBckBpBaOqBXYOb6CK6BPQCyBXmBLCJZI5DvBHE5BpBOTLHhCeB","tf6xCRCbfOjBoBS","shGklCbFFRMlBSF","3uBkzCViB7BLANcFW5BaHNc","g2DsvCNHTjC6BiBFe","4oF8qCrBZSnCkBiB","61FmnCmCYP0BjBkBbNRxBuBFJXRI","0xJyxB2BQI8BtBVTGOlB","m7J2vB4BGMSNcXJ","inGymCQWHsBPEXHFlB","40OqEkBLgBUc-BPDRclBMbNHhC","4qLulB2BaOPGKajBwBIWWE4BiB6BlBDTzBjBUV3BTgBAuBlCjBJZ","mgE0wCqCPboCzBXAnB","gqD-0CVSXNPRGbaN","igIigCmBeJWjCgBJvBoBH","2pEyxCOebCDWjBVBTcN","kzNsTcyBTSRBXlB","xVpHqBYSJgBcmBHGmBYHASXATeGoBsBJBuCgBHFnBYSFoBsBHlBwBSuCH2BDQRJFrDTBFMrBLAPgBBLxBlBdVEpBsBM8BZIApBTJVjBUrBrBlBLCSeG8BlBcSoBBgBlBsCB6BS8BTcXAVTHXSjBR1BUXLdZ8BEmBTeYuCFyBaJMlBuBJYeN2CS-BBkCa8BRBRcPCBwBf8B9BSC6BgBUFUNJZKUUPWXGCnBboBfdjBCCOQHMUtB6BsBkBGYPGdpBRDLaSgBHShBLFqBRYbGBwBNKRVcbOtCUHLdUnBfZDXYKcbSeKHElCZUHJgBhBS9CYdWHHuCSFIzBOAGbaKInBYMDVnBRzBcLdQtCmBRdpBZAbgBbFHRbwBJVgB3BRlBIxBeeH4BSEUhBDrBZJW7BMKUlBbdB7BOMmBTIjC-BCR7BUABjBPNNKGUZuBdRGlBRxBRKTLFyBfJGmBZAAnBUHO7BDJbKFTRKFelBGNRrBISmCVyBXIffuBtBD7BOIuBtBEKsCjBkDrCMMCuBMHBjBQDGoBaISRXxBalBeUuBjCMKgBlBmBeFMZLMiBeGDnBMd","zOsUSCMbYmBOACQTOISKH6BSN0BLdXSbHLcaKGoBTTdMNmBSmBOFHhBmBKC2BkBQAwBoBRM6BNATkBFiBrBnBFSYMOcWHQSQHAePSkBcCWlBHZVjBmBPJWZBfTeZLTc5C3CcXAhBhCclBlBnBSelBKKqBNOOYbhBvCaJFlBgBZOGDVhBbSXIYMRXhCMQaARdIRcQIPXTF7BZlBEPiBNB8B","5R2bAqBlBUJlCKFOQGT","-CmeREF8BnBKAPUNFZTDINkBEUR","nmBmhBOGYNOKZcHmBTJTUHmBZAGeaJHyBRIPoBRJvB2CF1CtBLxBGCsBRiBZtBQfPpBOrCgBeE8BSKQPeIOJAdgBNKvBRZEZPLGPgCuBWfSEFTtBJRxBuCRaU","jnCwecDWyBaKDuBaDHZOLImBNiBYkBcbKMQqDZJPxBfT7BsBJzBZRMnDd1BMJ","jlBwoBIqBfcZxBuBRIlBKA","7nB8tBHfKLZNCPgCeDgB","q0DioBUJFUkBkBKdWDkBkCcSEmBgB4BdgBbPlBKdJBsBvBsBKoBlBWKmB0BDEOTSBmBXqBlBYdlBUlCR3BuB9CjBjBQHA5BdLCTkBDcpBhBZQnBPdYH","qkEsqBMvCOBWmB","whEorBeaUjBiBRUICUaGEkBRYcIKuBhBNGTzBECoBxBfJSF5BlBES7COK","2_Di0BaIFanBXDfZPCVuBoB","soOxVuBHFUQaoBTQ6BNuBC-B7CrCZMKmBLIxBhBCpBmBZRlBQCgB2B","o0FszBT4BRKPjBWPEd","9jBymC0BNUeOdY8BSGWPUoBpCBFRMVRRNcvDBFTMXWN","-3O7HuBuBNWdF","y4FsgCMQTETuBbFDnBgBV","qsDgqCBWPKEcRCfbMRcG","ghHm9BIWTUKoBfQZJpBlCeAErBQQ","mnE6ThBsBH0BZLFOLvBQCMrBUBBjBY3BaiB","0wBucJsBNALefANvBRUGhBkBPiBSMd","6P0pBScaJIoBeOCOZJcyBnBKPuBfYVTKjCfnBIRSIMJ","-e-tBbaCciBEIyBmBDUqBXKUeHQrBFLyBvBGFrBfKLUhBdbCFTfAVRNaJZnBdgBlBMSHWeSHlCSTiBeUANxB6BdAoBQHBvBSNGeUBGvB","4rN7RTqDgBiCWXKIASfiBeyDnBRFWZIAWdJxBUxBnCgBANhCkBXPfOlBhBpBcRMkBSFUtBb_BqBRuBK","qsEkuBYeDwB7BRJXcI","k1E8zB8BLJgBIIgBLCcaBYYCWmBFBROIKULeWIGayB4BJS9BTAtBRLNWrBnDfO1BNtB1B","2sFs0BQcaIPKa4BTKTNFoBoBOAyBmBYGU3BJRwBPHViBbHRMEehBEVgBVFfOT-BbRCnBdYQxCVZCnBRb6BPHtClBjBOxBOIEeiBEYnCaLSuBOxBuBSY-BaDrBxC","zailCiBJDeUyBcUhBcfdCeSKHQnBRUmChBjBLrBbExCzCLkBHjBzBPNZUAgBb4BwBYFOKOdMAATG8BaURdU5BiBA","2c6qCpCgB3DREJqBAOdgBTcAFSbOAW8BjBGTkBQ","nlD0ZxBXOfaQ","v8EwaRHJZ0BJCY","roCsgBX6BdEVYAhB","nrEugBC6BURGOXaRDPnB","pkEokBa0BCSjBhBhBQLJ","_qD0pBBsBNANWRGfREzB6BBGP","16D2rBQLAY1BoBJ7CYF","r5CkyBRLDbclBMiB","n1E-vBgCkChB8BVMZXAZtBEKlBJfQZOO","l3Dm4BVLWbVxBQTamBEgC","lsEy1BTgBbEJxBQSYV","hiFu4BwCAT4BxBZ","zkG62BYMOTiBAN8CfDTYvB_BYjBAnB","_sF66BIyBmCUFSJKRNTmBbQhCHKjBfFatBMKkBN","n7CslCBecRKUHwBTUfPhBQlBqBOrDXVIfUFBoBKGsBLDxB","37Fo9BIoBZkBNjC","_qC6oCUUoBHAMbgBvBWRf","j1EgkCiBNCyB7BFMvB","vuEqqCdVKlBQJeO","zgD6sCYoBNuBTIDcRKA1DOM","xhEiuCS5BsBYDM","v8EgwCTXGPQBA5BMIMqC","thD4zC6BqBdmBPCjBZKlB","hsEiP4CcFWpBEvBYYuCgBGCNZHJTQlBkBOIJCwBWiBgB3BfGMjCSgBYMkBjBLJOHOoBlB4BwBsBaCCoBUHEeUHMUUHCeoB_B2BUOLTkBhBQJcRLrB4BXVdgBXHa0BHULLPQjBBa0BBSXTEoBmBFX4BeYPkBhCEnB1B1BGAxBnBGLmBZZJMTLfGCbqBPPf3BXCTNBTzBzBDbaiBrCzBFKlBmCQWPCoBULFhCNKJVRBCdTHrBCDeBnBpBPbI7BtBYbNxBMDkBmBBUFJNIEOgBUaRYYOJSMqBXKec5BsBVYUUDWhBcB","16E8gBK0BhBMfJEnBcFAtB","7tEqiBMFNaRALkBZGDRWdMCKlB","nzFksBhCwBJ3BUrCyByB"]},"names":{"cities":[["Istanbul",1582,793,0,10061000],["Paris",-554,98,0,9904000],["London",-693,-213,0,8567000],["Rome",206,894,0,3339000],["Madrid",-1160,958,1,5567000],["Berlin",228,-284,1,3406000],["Athens",1213,1224,1,3242000],["Kyiv",1424,-245,1,2709000],["Vienna",468,179,1,2400000],["Stockholm",460,-1058,1,1264000],["Geneva",-295,411,1,1240000],["Amsterdam",-343,-271,1,1031000],["Barcelona",-653,920,2,4920000],["St. Petersburg",1127,-1257,2,4553000],["Ankara",1934,819,2,3716000],["Algiers",-630,1444,2,3354000],["Milan",-62,500,2,2945000],["Frankfurt",-94,-12,2,2895000],["Lisbon",-1661,1038,2,2812000],["Naples",359,1005,2,2250000],["Bucharest",1265,478,2,1942000],["Hamburg",0,-392,2,1757000],["Brussels",-395,-107,2,1743000],["Warsaw",742,-301,2,1707000],["Budapest",676,235,2,1679000],["Munich",116,205,2,1275000],["Prague",313,-19,2,1162000],["Helsinki",828,-1211,2,1115000],["Zurich",-109,288,2,1108000],["Copenhagen",160,-631,2,1085000],["Dublin",-1064,-486,2,1059000],["Oslo",42,-1100,2,835000],["Tunis",16,1469,3,2412500],["Minsk",1134,-565,3,1805000],["Lyon",-399,453,3,1423000],["Seville",-1423,1248,3,1212045],["Sofia",1083,713,3,1185000],["Glasgow",-881,-732,3,1160000],["Belgrade",820,515,3,1099000],["Tirana",821,907,3,895350],["Palermo",297,1313,3,863000],["Thessaloniki",1087,937,3,828000],["Valencia",-898,1104,3,808000],["Oran",-977,1523,3,798000],["Riga",850,-849,3,742572],["Zagreb",462,445,3,722526],["Sarajevo",670,642,3,696731],["Chișinău",1406,152,3,688134],["Vilnius",973,-618,3,542366],["Tallinn",833,-1128,3,394024],["Valletta",415,1559,3,368250],["Bergen",-259,-1161,3,213585],["İzmir",1499,1112,4,2587000],["Birmingham",-799,-337,4,2285000],["Manchester",-802,-450,4,2230000],["Florence",100,687,4,1500000],["Bursa",1613,879,4,1492000],["The Hague",-388,-245,4,1406000],["Marseille",-374,731,4,1400000],["Odessa",1556,170,4,991000],["Konya",1970,1049,4,919000],["Bilbao",-1041,656,4,875552],["Lviv",993,-75,4,803880],["Bordeaux",-830,510,4,803000],["Kraków",703,-54,4,756000],["Gdańsk",556,-514,4,740000],["Catania",455,1375,4,674542],["Dresden",260,-122,4,617515],["Constantine",-310,1512,4,605179],["Annaba",-203,1453,4,503524],["Skopje",943,813,4,494087],["Pristina",910,743,4,465186],["Belfast",-1014,-616,4,450406],["Kaliningrad",669,-566,4,434954],["Bratislava",524,179,4,423737],["Vigo",-1529,668,4,378952],["Sousse",58,1579,4,327004],["Iași",1308,158,4,325914],["Córdoba",-1306,1218,4,321376],["Smolensk",1388,-735,4,320991],["Ljubljana",346,425,4,314807],["Constanța",1465,457,4,303399],["Brest",924,-317,4,300715],["Zhytomyr",1303,-191,4,282192],["Bern",-191,337,4,275329],["Venice",181,501,4,270816],["Malmö",189,-623,4,269349],["Le Havre",-707,8,4,242124],["Pskov",1076,-1000,4,201990],["Podgorica",759,787,4,145850],["Kristiansand",-119,-904,4,63814],["Stuttgart",-58,134,6,2944700],["Turin",-182,542,6,1652000],["Leeds",-752,-477,6,1529000],["Porto",-1550,786,6,1337000],["Lille",-484,-94,6,1044000],["Rotterdam",-376,-226,6,1005000],["Cologne",-212,-107,6,1004000],["Nice",-220,691,6,927000],["Antwerp",-386,-149,6,920000],["Newcastle",-735,-609,6,882000],["Cardiff",-901,-243,6,861400],["Toulouse",-686,666,6,847000],["Liverpool",-850,-450,6,811000],["Antalya",1849,1201,6,783000],["Łódź",645,-236,6,758000],["Tangier",-1446,1432,6,750060],["Nuremberg",77,60,6,737304],["Bremen",-80,-341,6,724909],["Zaragoza",-904,859,6,649404],["Genoa",-85,617,6,647497],["Gothenburg",118,-855,6,537797],["Eskişehir",1746,891,6,514869],["Edinburgh",-817,-730,6,504966],["Homyel",1396,-466,6,480951],["Strasbourg",-164,154,6,439972],["Murcia",-985,1263,6,406807],["Granada",-1217,1317,6,388290],["Palma",-634,1126,6,375773],["La Coruña",-1474,555,6,370610],["Vitsyebsk",1261,-745,6,342700],["Valladolid",-1221,804,6,322304],["Cluj-Napoca",1024,261,6,316748],["Cádiz",-1471,1340,6,283157],["Batna",-354,1600,6,280798],["Sétif",-421,1527,6,274744],["Pamplona",-947,721,6,274545],["Adapazarı",1706,785,6,260109],["Aarhus",13,-681,6,237551],["Velikiy Novgorod",1227,-1118,6,218717],["Rennes",-857,143,6,209375],["Burgas",1421,661,6,195966],["Cork",-1245,-364,6,188907],["Gibraltar",-1397,1402,6,187083],["Turku",676,-1216,6,175945],["Stavanger",-249,-1001,6,173132],["Patra",1034,1227,6,163360],["Limoges",-673,421,6,152199],["Melilla",-1197,1536,6,141308],["Iraklio",1396,1495,6,137154],["Uppsala",429,-1116,6,133117],["Sassari",-121,1026,6,120729],["Ourense",-1457,674,6,118107],["Setúbal",-1646,1065,6,117974],["Vyborg",1021,-1317,6,117201],["Daugavpils",1019,-763,6,111564],["Luxembourg",-277,36,6,107260],["Velikiye Luki",1248,-872,6,103149],["Tartu",969,-1038,6,101092],["Lahti",849,-1310,6,98826],["Linköping",329,-944,6,96732],["Limerick",-1235,-449,6,90054],["Jönköping",247,-867,6,89780],["Liepaga",672,-770,6,85132],["Ceuta",-1399,1429,6,78674],["La Rochelle",-851,360,6,76997],["Skien",-23,-1020,6,73330],["Kalamata",1089,1354,6,71823],["Andorra",-694,790,6,53998],["Pärnu",844,-1010,6,44192],["Haugesund",-269,-1052,6,40321],["Monaco",-208,689,6,36371],["Wick",-760,-1001,6,7147],["Lerwick",-620,-1173,6,6594],["Chernobyl",1368,-339,6,0]],"countries":[["Vatican City",203,893,6],["United States of America",-6399,-4455,2],["Jersey",-868,16,6],["Guernsey",-897,-16,6],["Isle of Man",-934,-557,6],["United Kingdom",-777,-550,2],["Ukraine",1557,-202,3],["Turkey",2089,836,2],["Tunisia",-95,1823,3],["Switzerland",-192,359,4],["Sweden",424,-1800,3],["Spain",-1147,995,2],["Slovakia",657,100,6],["Slovenia",377,423,6],["Serbia",855,580,5],["San Marino",195,668,6],["Russia",1963,-1378,2],["Romania",1149,356,3],["Portugal",-1563,961,2],["Poland",644,-261,3],["Norway",-17,-1262,3],["Netherlands",-295,-276,5],["Morocco",-1679,1864,3],["Montenegro",744,751,6],["Moldova",1368,113,6],["Monaco",-209,689,6],["Malta",408,1560,5],["North Macedonia",961,861,6],["Luxembourg",-280,22,6],["Lithuania",888,-648,5],["Liechtenstein",-33,319,6],["Latvia",928,-878,5],["Kosovo",887,755,6],["Italy",85,582,2],["Ireland",-1170,-480,3],["Hungary",709,277,5],["Greece",1011,1087,3],["Germany",-22,-106,2],["France",-564,337,2],["Åland",549,-1163,6],["Finland",876,-1578,3],["Estonia",913,-1064,6],["Denmark",-61,-660,4],["Czech Republic",382,-1,5],["Turkish Republic of Northern Cyprus",2168,1302,6],["Cyprus",2124,1353,5],["Croatia",491,442,6],["Bulgaria",1235,703,4],["Bosnia and Herzegovina",642,619,5],["Belgium",-363,-99,2],["Belarus",1190,-570,4],["Austria",308,265,4],["Andorra",-692,786,6],["Algeria",-755,2520,3],["Albania",855,978,6]]},"legs":{"legs":[["Prague","Nuremberg",294,251,"yuCtEGG5BCzBkB_BmChD2C9CqCzBI5Ba7CWdFFRFAXOjBsBXA_BbtBMhCFfJfGlCmBnBuBnCUxC0B3BuBNkB3BYlC2BVA3ElBnBapDBtFkBbfODHDIN"],["Nuremberg","Strasbourg",328,261,"qTgPHOIENEcgBLSRQrBWlDGrCsBnBO_DKhDkBhDInCQpBAhFd3BM_BatBETDrD7BlDJ_BhB3BSxBhC1BZHQjCgCBGOSCUPEJMR-CnByBf6B9DuFlCqCnBKXPZ2CeQ"],["Strasbourg","Milan",478,362,"hpB4mBdPzBsBhCMAOKkBhB4BC2BnBuBNcNqCD2BMOCgBH6DiB8EoBgDyBEDIa6BeWiBCiB0BQ0BCoB2B0DUgBkBY8BB0CyCGYAiCGOcKcJYCmDmBLAW2BEiEjBuCAyBSegCSWQ6BoCS0BiBecoBOsCrBkCJiDQgCaqBDWRKKKiBMIoBAUXiCHuBY4DIBAIDmCiBgBQbehBIA"],["Milan","Vienna",885,625,"3Pm9DHAmByBOPElBNjBIRQLsBZDCkBHqCbsCtBkBJkCSqEoCkBKUQcsBaCiBNYB8E4B4BCgBIWDcRDBwBOQKGSAKDO0CFwBbmDMWDWJ0DxCiBH-FsCsCM2CjByCrC4DlC2E7DoBX-I7CcVDEHjBFR7B9E1BjCFzBRrCGVWRaF8BEUFOVB_BGTSD-BS0BFmBToBnB4CLmBbWHDDmEvB8BGkBaAQKEmBDeVIPoBAmBjByCLgBLOPKdF5BMpBFxBIVQNmBLwCFODWdKDiCYOBUVMBgBYKAULwB5BcT6CvBgBD2DIMTEXA9CMTaNGNEfHvBOxBRnCgBhCFRhBbDnBSxBctBBxCGxBIdqB7BHzCUZEpB"],["Vienna","Prague",333,251,"k1DusBCOB7BFbJLQVmBJGZgBlBGtBcnBOxCD5BQ3BBRzBtCVnChBrCCTKbc3CBFKIDEtBHRH7DpC3DlB3CvBtBN1DJpBPHIDNlDxBtBLjBnB_BPRNf_BRXnCdvC1CjF3D5BjCGaFF"],["Wrocław","Dresden",269,231,"45DpkBLCRcFgBnBHnBGvBqBjElBpD5BtCDhExB9C5BpBJtBVhFoD5CczBeNAzBZZDtFmB_FAbMnBgBzBK3BB1BJRGrByCYU"],["Dresden","Hamburg",500,377,"6gCzeXTa3Bf7FGPyBrBMjBcrBIbG9BFpBjBlDCZGPININLHJXfVR3BvBhBNXN3ClBvCZzCJ_BTZVPnCVXPJNjBC7DfNQenCAnCILpDjBRNNVd7C3ChDpCxDlBV9BVnC7B_CXzBZrDjBbd5CTpBPhCnBhEZrCExClBnDBvCLzEGPeLABI"],["Hamburg","Amsterdam",466,365,"DhiDCHMAWSLgBDkBCsCzCH5BK5F2DnBIRK3BuC3BgCdE5BVxDiBTOnBqBhBGdctBKzCsBNaNgCD0CjB0BT4ClByCHqBK4BfU1EHlE1BrBdlBFpBErEuBXEaBpFFVEvCYtCIhEmBZCEARMnBKrDVjEMhBNrHzEJJITBtBHOLEPe"],["Amsterdam","Brussels",202,173,"71CnkCQdMDINEYFqBJQLIJCCJCQEQQYE4BIWLkD2CSVChBiCZUPkBfkBJmBP8DfyCHDfkBxC4ElBaxBMRKPYL4BRQHCCHAGDQFuBX2BJqBBqBU8BPkB"],["Brussels","Reims",269,178,"piDlbQjBTJZONeS0Bb0CEQSKT6C_CqBECFE3DB7EkBPQVsBPSRGhBFRE7CkDjCeXSEAIcI8CoB-EoDoEoCwB0B8BiCiBUWMeUqDkByCBiBED"],["Paris","Lyon",463,391,"zqEuYSanBQBoBXmBDWOgBmCiDc2EWkBiDwC0BwCwEuD2B8B2BqCUQmDqByB-BoBce-BqC2BQSe-CSgBsFiDqDkDIqBMSmCmBckCYgB-CoBnByBV0BJoCDgEGoBagDAwBJkBtB-CPoCDFd0DrBkEA4BgCgF"],["Lyon","Barcelona",640,532,"zjDyxDe4BbkCCmBLOhBmFCkBWoDE6CL6CMsBDFCmBNyBzBgDB-CNgDpBmDAuDhB-BEcQgByBuBPBJsBTiBbelCqBlCa3CqDnBE9DqBnCiB7F-DnCMxBkB_BY5EoC9CqC_BYhBYKKDchBaHMW4CA6ChBUNWPqCRsBBqBtBwDMyBsB-CCSHyDHgBTiBN2BNSnBKZWNkBtBkFEcNMVgCdI5BkBrBEtBiBvBY7CgB3BgC"],["Barcelona","Valencia",350,303,"xjFgmHGANSLEdBGBLM9BqBdK9BFnCQjBLvBcZBjBKpBFrDStCAlBSzBM_CoBrBclBkBvBgB_B2BpEqF9B8ClBuCPUnDiCbyCvBmB1BqDNIjBDTIVuB7BsChBgB1F0HpBoCBMED"],["Valencia","Madrid",355,303,"9_Gy0IDECJpETtDWdT5CNxBb7BvBhBPjBfPDzCSbAhDfpCObBhEtBjBSpBAVMrBKhBVtBFrBnBRvCzB9BJ5BNXAlBHVZLPXRL3BPjCnBrBNjBlBpBPVnBpBLZ3BnBhCNP1BddfLZKfHN9BNZjBvC5CdpB"],["Madrid","Porto",560,421,"liJ-uHjCzBnBLPnCbhBJfTT1BZhC3CzBLxCpBCF_CebahBKZAjBLS1BFNCpBJbxCTjBhBJlBLD1BIXRVhBTNvBNXN1CJpCdlCFLPGNMDDDlBYXARKnCC_EuBzCC5DsBxB-BlCqBrBExBb1CbtBfzCAhCVlDKHRC5BPH5BDpBrBhDU7CZlBNhBZlBEDPXOpBRXXLrBtBErBV_CKXZfFdRCxDM3BSjBYpErBpBALKZ"],["Vienna","Budapest",244,214,"k1DusBDqBIAEIWBwBIqE4BEFgBmBSImBAgBoB0BKcUuDe-E6D8Be8BKwEhBkCB8Fe2BS4ByBaKuBH6BBiFcHBoBfHNEG"],["Budapest","Ljubljana",461,381,"qoF86BxKiKhGuIrGgErMuKhFgBtFjDzFlBjG8BjDsBtB-DtFqEhGWvGmD1BsC"],["Ljubljana","Venice",242,187,"u2CoqDEAPeXLlBOzB8BHeU4CPmBlBQ1CALMDUNKvBHVEhBeOaLUdhBxD_CzErBtBJNCEDpBevI0CnBY1E8DrDgCDmBZO"],["Venice","Salzburg",436,266,"urBi8DaNElBsD_B2E7DoBXwIzCOHcVDEHjBFR7B9E1BjCFzBRrCGVKJaL4BCkBFOVB_BGTIDoCS0BFmBToBnBcHwBAyBfaHfZrDdxC9BZnBJhBZOaNDjBGLsBrBKRGpBFdVhBjC5BdhBRvBJpDJhBdX9BNPThBnDpBvBlBvCjBXCbkBACF"],["Salzburg","Zurich",455,342,"04Bq7BBGjBAjBaZHzBrBbFrFAnDgBzGDvBf1BJPJRhBDhCBFJtBCIEHNEJCHARTZxBjCRLHTStJgDjKOhCQjBOCJlB8BzBqD3DoDhByBJoBUiBCmBJcjBoBXFzBEtBlB7BuBxCOVHzBlBPDpBKbApC1BrBNjBBRGJMSuBRmBZQ7BQDKGA"]],"at":{"Prague":[314.1,-17.7],"Nuremberg":[77.3,59.9],"Strasbourg":[-164.2,155.0],"Milan":[-62.9,500.8],"Vienna":[468.5,177.8],"Wrocław":[487.1,-145.3],"Dresden":[259.2,-122.4],"Hamburg":[-0.4,-392.1],"Amsterdam":[-343.4,-273.1],"Brussels":[-393.2,-108.7],"Reims":[-429.5,64.7],"Budapest":[673.1,235.4],"Ljubljana":[345.7,425.1],"Venice":[173.9,496.2],"Salzburg":[226.6,237.2],"Zurich":[-109.1,288.6],"Munich":[116.6,204.6],"Innsbruck":[105.3,300.5],"Lyon":[-398.4,454.2],"Barcelona":[-654.2,920.1],"Valencia":[-895.8,1106.3],"Madrid":[-1160.8,955.7],"Paris":[-554.5,97.8],"Porto":[-1548.8,786.6]}}};
var VOICE = {"laugh1":[0.07,1.34],"laugh2":[1.48,1.205],"look":[2.755,1.61],"turn":[4.435,0.87],"hold":[5.375,0.98],"here":[6.425,0.86],"toofar":[7.355,0.9],"stop":[8.325,2.02],"wow":[10.415,0.78],"perfect":[11.265,0.67],"verygood":[12.005,0.97],"notbad":[13.045,0.82],"nobody":[13.935,1.33],"full":[15.335,1.9],"tickles":[17.305,1.09],"catch":[18.465,0.6],"sorry":[19.135,0.76],"oops":[19.965,0.6],"comeback":[20.635,1.37],"still":[22.075,1.24],"year":[23.385,1.18],"honk":[24.635,0.77],"problem":[25.475,1.03],"box":[26.575,1.12],"merry":[27.765,1.34],"stop1":[8.325,0.66],"jing":[29.175,0.42],"win":[29.665,1.5],"ok":[31.235,1.0],"low":[32.305,0.95],"fan":[33.325,1.75],"_":[[3.475,0.19],[5.415,0.21],[5.655,0.17],[6.565,0.18],[9.285,0.2],[12.055,0.22],[13.105,0.2],[14.005,0.2],[14.245,0.21],[14.505,0.19],[16.215,0.21],[22.295,0.15],[22.835,0.21],[23.705,0.21],[26.815,0.24],[27.835,0.2]],"loop":[0.3,63.36],"lobby":[0.3,51.84],"boot":{"boot":[0.12,4.3],"deer1":[4.54,1.0],"deer2":[5.66,0.95]},"horn":{"horn":[0.1,1.6],"toot":[1.8,0.95]}};
var FILES = {"truck-r.webp": "img/truck-r.webp?v=8b65cbed", "truck-l.webp": "img/truck-l.webp?v=ce9f0991", "sleigh.webp": "img/sleigh.webp?v=98ae0783", "start.mp4": "img/start.mp4?v=c6f0f606"};
var FILM = "";
var REEL = {"start":{"codec":"avc1.640028","desc":"AWQAKP/hAB5nZAAorNmASQd+eSagICAoAAADAAgAAAMBgHjBjNABAAZo6XlPI8D9+PgA","w":1156,"h":938,"fps":24.0,"n":124,"keys":[0],"size":[75817,36587,11030,3769,4864,36467,12078,4031,4784,39832,12192,4801,3477,37815,12841,5290,3820,38016,13228,5258,3970,38353,14204,5741,4021,39828,12902,7164,4881,39895,10281,4685,3514,35840,9543,4180,3576,38412,11842,6169,3775,39047,12893,4334,5379,42053,9851,3289,4236,37172,10081,3555,4263,40350,10584,3540,5092,36325,12422,4276,6781,41858,12494,4561,5198,33592,11526,3713,4751,40976,12045,4133,5474,51126,12480,5409,6144,56309,13167,6591,4824,53884,9607,7098,3141,48259,9920,3820,3270,44938,11906,4200,4560,42756,10864,4801,4364,42704,13261,5153,4033,42341,9434,2871,4493,39765,11612,3756,4831,34434,9863,3670,4193,35020,12176,3819,6547,32243,10850,3248,4691,11928,5661,4535],"gap":[2379,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"at":[0,4,2,1,3,8,6,5,7,12,10,9,11,16,14,13,15,20,18,17,19,24,22,21,23,28,26,25,27,32,30,29,31,36,34,33,35,40,38,37,39,44,42,41,43,48,46,45,47,52,50,49,51,56,54,53,55,60,58,57,59,64,62,61,63,68,66,65,67,72,70,69,71,76,74,73,75,80,78,77,79,84,82,81,83,88,86,85,87,92,90,89,91,96,94,93,95,100,98,97,99,104,102,101,103,108,106,105,107,112,110,109,111,116,114,113,115,120,118,117,119,123,121,122]},"film":0};
function ASSET(n) { if (n === "deer.webp") return document.getElementById("deerImg").src; return FILES[n]; }
/* small helpers */
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
var lerp = function (a, b, t) { return a + (b - a) * t; };
var rnd = function (a, b) { return a + Math.random() * (b - a); };
var pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
var ease = {
  io: function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
  soft: function (t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },
  out: function (t) { return 1 - Math.pow(1 - t, 3); },
  back: function (t) { var c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
};
var CALM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
var XMAS = (function (d) { return d.getMonth() === 11 && d.getDate() < 28; })(new Date()); // 1-27 December: Santa says "Merry Christmas", later "Happy New Year"
var LITE = false;                       // switched on by itself on slow computers
var PHONE = false, U = 1, VW = 0, VH = 0;
var ROADS = 1.25;                       // a normal road is about 25% longer than the straight line: the red circle counts with it
var bytes = function (s) { var b = atob(s), a = new Uint8Array(b.length), i; for (i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }; // base64 text -> file
var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
/* one clock for everything that moves */
var Clock = (function () {
  var subs = [], last = 0, slow = 0, n = 0, me = { speed: 1 };
  function frame(t) {
    var dt = Math.min(.05, (t - last) / 1000 || .016), raw = t - last; last = t;
    if (!document.hidden && raw < 400) { n++; if (raw > 34) slow++; if (n > 90) { if (slow > 60 && !LITE) { LITE = true; layout(); } n = slow = 0; } }
    dt *= me.speed; for (var i = 0; i < subs.length; i++) subs[i](t / 1000, dt);
    requestAnimationFrame(frame);
  }
  me.on = function (f) { subs.push(f); }; me.start = function () { requestAnimationFrame(frame); }; return me;
})();
/* value animation as a promise; speed can be raised by a click (Tween.rush) */
var Tween = (function () {
  var list = [], me = { rush: 1 };
  Clock.on(function (t, dt) {
    if (me.hold) return; // a window is open: the game waits
    for (var i = list.length - 1; i >= 0; i--) {
      var a = list[i]; if (!a) continue; a.t += dt * 1000 * (a.fast ? me.rush : 1); var k = clamp(a.t / a.ms, 0, 1); a.f(a.e(k), k);
      if (k >= 1 && list[i] === a) { list.splice(i, 1); a.done(); }
    }
  });
  me.clear = function () { list.length = 0; }; // whoever waits for them, waits for ever
  me.run = function (ms, f, e, fast) { return new Promise(function (r) { list.push({ t: 0, ms: Math.max(1, ms), f: f, e: e || ease.io, fast: fast, done: r }); }); };
  return me;
})();
function icon(n, extra) {
  if (n === 'whatsapp') return '<svg class="ic" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' + ICONS.whatsapp + '"/></svg>';
  return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (extra || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[n] + '</svg>';
}
function iconImage(n, color, w) {
  var im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="' + (w || 2) + '" stroke-linecap="round" stroke-linejoin="round">' + ICONS[n] + '</svg>'); return im;
}
var store = {
  get: function (k, d) { try { var v = localStorage.getItem('spx-xmas-' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: function (k, v) { try { localStorage.setItem('spx-xmas-' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
};

/* Map of Europe on a canvas. World units are km (Lambert conformal conic projection), y goes down.
   Data: Natural Earth, public domain. */
var GeoMap = (function () {
  var COL = { sea: '#F5EFE4', land: '#FBDCE6', town: '#F6B9CC', road: '#EFCAD6', motorway: '#C9A9B4', border: '#6b5b61', text: '#2b2226', city: '#5a474e' };
  var AB = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', IX = {}, i;
  for (i = 0; i < 64; i++) IX[AB.charCodeAt(i)] = i;
  function decode(s) {
    var o = [], p = 0, x = 0, y = 0;
    while (p < s.length) for (var k = 0; k < 2; k++) {
      var n = 0, sh = 0, b; do { b = IX[s.charCodeAt(p++)]; n |= (b & 31) << sh; sh += 5; } while (b & 32);
      n = n & 1 ? -((n + 1) >> 1) : n >> 1; if (k) { y += n; o.push(x / 4, y / 4); } else x += n;
    }
    return o;
  }
  function path(list, close) {
    var p = new Path2D();
    list.forEach(function (a) { p.moveTo(a[0], a[1]); for (var j = 2; j < a.length; j += 2) p.lineTo(a[j], a[j + 1]); if (close) p.closePath(); });
    return p;
  }
  var me = { cam: { x: 60, y: 120, s: .7 }, decode: decode, lines: [], names: null, skip: {} };
  var cv, c, P = {}, cur = null, next = null, mix = 0, world = null, dirty = true, D = 1;

  me.load = function (data) {
    cv = $('#map'); c = cv.getContext('2d', { alpha: false });
    var dec = function (l) { return l.map(decode); };
    P.land = path(dec(data.land.land), true); P.lake = path(dec(data.land.lake), true); P.border = path(dec(data.land.border)); P.river = path(dec(data.land.river));
    me.lines = dec(data.road.motorway); P.motorway = path(me.lines); P.road = path(dec(data.road.road)); P.town = path(dec(data.urban.urban), true);
    me.names = data.names;
  };
  /* draws one still picture of the map */
  function layer(cam, w, h, d, rough) {
    var k = document.createElement('canvas'); k.width = Math.round(w * d); k.height = Math.round(h * d); var g = k.getContext('2d', { alpha: false }), s = cam.s;
    g.fillStyle = COL.sea; g.fillRect(0, 0, k.width, k.height);
    g.setTransform(s * d, 0, 0, s * d, (w / 2 - cam.x * s) * d, (h / 2 - cam.y * s) * d); g.lineJoin = g.lineCap = 'round';
    var px = function (v) { return v / s; }, z = clamp((s - .5) / 1.3, 0, 1);
    g.fillStyle = COL.land; g.fill(P.land);
    if (!rough) { g.fillStyle = COL.town; g.fill(P.town); }
    g.strokeStyle = COL.sea; g.lineWidth = px(lerp(1, 1.8, z)); g.stroke(P.river); g.fillStyle = COL.sea; g.fill(P.lake);
    if (!rough) { g.strokeStyle = COL.road; g.lineWidth = px(lerp(.7, 1.3, z)); g.stroke(P.road); }
    g.strokeStyle = COL.motorway; g.lineWidth = px(lerp(.8, 1.7, z)); g.stroke(P.motorway);
    g.strokeStyle = COL.border; g.globalAlpha = .75; g.lineWidth = px(lerp(.9, 1.4, z)); g.setLineDash([px(7), px(3), px(1.5), px(3)]); g.stroke(P.border); g.setLineDash([]); g.globalAlpha = 1;
    labels(g, cam, w, h, d, rough);
    return { c: k, x: cam.x, y: cam.y, s: s, w: w, h: h };
  }
  function labels(g, cam, w, h, d, rough) {
    var taken = [], s = cam.s, big = clamp(U, .85, 1.3), list = [];
    g.setTransform(d, 0, 0, d, 0, 0); g.textBaseline = 'middle'; g.lineJoin = 'round';
    var put = function (n, x, y, size, weight, color, dot) {
      var X = (x - cam.x) * s + w / 2, Y = (y - cam.y) * s + h / 2; if (X < -60 || Y < -20 || X > w + 60 || Y > h + 20) return;
      g.font = weight + ' ' + size + 'px "Exo 2",Arial,sans-serif'; var tw = g.measureText(n).width, bx = dot ? X + 7 : X - tw / 2, b = [bx - 6, Y - size * .75, bx + tw + 6, Y + size * .75];
      if (dot) b[0] -= 8; for (var j = 0; j < taken.length; j++) { var t = taken[j]; if (b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]) return; }
      taken.push(b); if (dot) { g.beginPath(); g.arc(X, Y, 2.6 * big, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.3; g.strokeStyle = COL.city; g.stroke(); }
      g.textAlign = 'left'; g.lineWidth = 3.4; g.strokeStyle = 'rgba(251,226,234,.92)'; g.strokeText(n, bx, Y); g.fillStyle = color; g.fillText(n, bx, Y);
    };
    me.names.countries.forEach(function (n) { if (n[3] <= (s > 1.1 ? 6 : 5) && !/Vatican|States|Northern Cyprus|Jersey|Guernsey|Isle/.test(n[0])) put(n[0], n[1], n[2], (n[3] <= 3 ? 16 : 14) * big, 700, COL.text); });
    if (!me.skipBoxes) me.skipBoxes = [];
    me.names.cities.forEach(function (n) { if (!me.skip[n[0]]) list.push(n); });
    list.sort(function (a, b) { return b[4] - a[4]; }); var lim = rough ? 46 : s > 1.1 ? 200 : 90;
    list.slice(0, lim).forEach(function (n) { put(n[0], n[1], n[2], 12.5 * big, 500, COL.city, true); });
  }
  me.resize = function () {
    D = Math.min(LITE ? 1 : 2, window.devicePixelRatio || 1); cv.width = Math.round(VW * D); cv.height = Math.round(VH * D);
    if (!world) world = layer({ x: 20, y: 60, s: .62 }, 2300, 2050, 1, true);
    cur = layer(me.cam, VW, VH, D); next = null; dirty = true;
  };
  function blit(L, alpha) {
    var cam = me.cam, k = cam.s / L.s; if (alpha <= 0) return; c.globalAlpha = alpha;
    c.drawImage(L.c, (L.x - cam.x) * cam.s + VW / 2 - L.w * k / 2, (L.y - cam.y) * cam.s + VH / 2 - L.h * k / 2, L.w * k, L.h * k); c.globalAlpha = 1;
  }
  me.draw = function () {
    if (!dirty || !cur) return; dirty = false; c.setTransform(D, 0, 0, D, 0, 0); c.imageSmoothingQuality = 'high';
    if (Math.abs(me.cam.s - cur.s) > 1e-6 || Math.abs(me.cam.x - cur.x) > 1e-6 || Math.abs(me.cam.y - cur.y) > 1e-6) { c.fillStyle = COL.sea; c.fillRect(0, 0, VW, VH); blit(world, 1); blit(cur, 1 - clamp(mix * 1.6 - .6, 0, 1)); if (next) blit(next, clamp(mix * 1.5, 0, 1)); }
    else blit(cur, 1);
  };
  /* flight of the camera to a new place */
  me.go = function (to, ms) {
    var a = { x: me.cam.x, y: me.cam.y, s: me.cam.s }; next = layer(to, VW, VH, D); mix = 0; var far = Math.hypot(to.x - a.x, to.y - a.y) * Math.min(a.s, to.s) / VW, dip = clamp(far * .35, 0, .3);
    return Tween.run(ms, function (k, t) {
      me.cam.s = Math.exp(lerp(Math.log(a.s), Math.log(to.s), k)) * (1 - dip * Math.sin(Math.PI * t)); me.cam.x = lerp(a.x, to.x, k); me.cam.y = lerp(a.y, to.y, k); mix = k; dirty = true;
    }, ease.io).then(function () { me.cam = { x: to.x, y: to.y, s: to.s }; if (next) { cur = next; next = null; } dirty = true; });
  };
  me.drift = function (x, y, s) { me.cam.x = x; me.cam.y = y; me.cam.s = s; dirty = true; };
  me.touch = function () { dirty = true; };
  me.pt = function (x, y) { return [(x - me.cam.x) * me.cam.s + VW / 2, (y - me.cam.y) * me.cam.s + VH / 2]; };
  me.inv = function (X, Y) { return [(X - VW / 2) / me.cam.s + me.cam.x, (Y - VH / 2) / me.cam.s + me.cam.y]; };
  /* camera that shows the box of a road inside the free part of the window */
  me.fit = function (box, free, max) {
    var s = Math.min((free[2] - free[0]) / Math.max(60, box[2] - box[0]), (free[3] - free[1]) / Math.max(60, box[3] - box[1]), max || 2.3), X = (free[0] + free[2]) / 2, Y = (free[1] + free[3]) / 2;
    return { x: (box[0] + box[2]) / 2 - (X - VW / 2) / s, y: (box[1] + box[3]) / 2 - (Y - VH / 2) / s, s: s };
  };
  return me;
})();
/* a road with real kilometres: at(km) gives the place and the direction */
function Road(leg, km) {
  var a = GeoMap.decode(leg[4]), n = a.length / 2, L = [0], i, sum = 0; this.a = a; this.from = leg[0]; this.to = leg[1]; this.km = km;
  for (i = 1; i < n; i++) { sum += Math.hypot(a[i * 2] - a[i * 2 - 2], a[i * 2 + 1] - a[i * 2 - 1]); L.push(sum); }
  this.L = L.map(function (v) { return v / sum * km; }); this.n = n; this.start = [a[0], a[1]]; this.end = [a[n * 2 - 2], a[n * 2 - 1]];
  this.air = Math.hypot(this.end[0] - a[0], this.end[1] - a[1]);
  this.box = [1e9, 1e9, -1e9, -1e9]; for (i = 0; i < n; i++) { this.box[0] = Math.min(this.box[0], a[i * 2]); this.box[1] = Math.min(this.box[1], a[i * 2 + 1]); this.box[2] = Math.max(this.box[2], a[i * 2]); this.box[3] = Math.max(this.box[3], a[i * 2 + 1]); }
}
Road.prototype.pos = function (km) {
  var L = this.L, a = this.a, lo = 0, hi = this.n - 1; km = clamp(km, 0, this.km); while (hi - lo > 1) { var m = (lo + hi) >> 1; if (L[m] <= km) lo = m; else hi = m; }
  var t = (km - L[lo]) / Math.max(1e-6, L[hi] - L[lo]); return [lerp(a[lo * 2], a[hi * 2], t), lerp(a[lo * 2 + 1], a[hi * 2 + 1], t), lo];
};
/* direction, smoothed over some km so that the truck does not shake */
Road.prototype.dir = function (km, w) { var p = this.pos(km - w), q = this.pos(km + w), d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; };

/* Everything that lives on the map: road, range ring, truck, reindeer, pins, small traffic */
var Scene = (function () {
  var cv, c, D = 1, pics = {}, puffs = [], cars = [], dash = 0;
  var S = {
    road: null, done: [], km: 0, extra: 0, truck: 0, hop: 0, flip: 1, tilt: 0, move: 0, hat: 1,
    guess: 0, ring: 0, ringKm: 0, ang: 0, knob: 0, dest: 0, pinHop: 0, deer: 0, flag: '', flagA: 0, knobSeen: 1, hide: false
  };
  function img(n) { var i = new Image(); i.src = ASSET(n); return i; }
  function load() {
    cv = $('#live'); c = cv.getContext('2d'); pics.r = img('truck-r.webp'); pics.l = img('truck-l.webp'); pics.deer = img('deer.webp');
    Object.keys(CARGO).forEach(function (k) { pics['i' + k] = iconImage(CARGO[k][0], '#fff', 2.1); });
  }
  function resize() { D = Math.min(LITE ? 1 : 2, window.devicePixelRatio || 1); cv.width = Math.round(VW * D); cv.height = Math.round(VH * D); }
  /* little cars on the motorways */
  function traffic() {
    cars = []; if (CALM) return; var n = LITE ? 10 : PHONE ? 16 : 34, tries = 0, a = GeoMap.inv(0, 0), b = GeoMap.inv(VW, VH);
    while (cars.length < n && tries++ < 3000) {
      var l = pick(GeoMap.lines); if (l.length < 8) continue; var m = (l.length >> 2) * 2; if (l[m] < a[0] || l[m] > b[0] || l[m + 1] < a[1] || l[m + 1] > b[1]) continue;
      cars.push({ l: l, i: 0, t: Math.random(), v: rnd(9, 20), d: Math.random() < .5 ? 1 : -1, r: Math.random() < .4, c: pick(['#fff', '#fff', '#8f7a82', '#4a4a4e', '#d9b4bf']) });
    }
  }
  function drawCars(dt) {
    for (var j = 0; j < cars.length; j++) {
      var k = cars[j], l = k.l, n = l.length / 2, i = k.d > 0 ? k.i : n - 2 - k.i, p = [l[i * 2], l[i * 2 + 1]], q = [l[i * 2 + 2], l[i * 2 + 3]]; if (k.d < 0) { var z = p; p = q; q = z; }
      var len = Math.hypot(q[0] - p[0], q[1] - p[1]) * GeoMap.cam.s || 1; k.t += k.v * dt / len; if (k.t >= 1) { k.t = 0; k.i++; if (k.i > n - 2) k.i = 0; }
      var P = GeoMap.pt(lerp(p[0], q[0], k.t), lerp(p[1], q[1], k.t)), w = k.r ? 9.5 : 6.5, h = k.r ? 3.8 : 3.4; c.save(); c.translate(P[0], P[1]); c.rotate(Math.atan2(q[1] - p[1], q[0] - p[0])); c.translate(0, 2.2); round(-w / 2, -h / 2, w, h, 1.2); c.fillStyle = k.r ? '#fff' : k.c; c.fill(); c.lineWidth = .9; c.strokeStyle = 'rgba(70,45,55,.6)'; c.stroke(); if (k.r) { c.fillStyle = '#E3000F'; c.fillRect(w / 2 - 3, -h / 2, 3, h); } c.restore();
    }
  }
  function line(road, a, b) {
    var p = road.pos(a), q = road.pos(b), P = GeoMap.pt(p[0], p[1]); c.beginPath(); c.moveTo(P[0], P[1]);
    for (var i = p[2] + 1; i <= q[2]; i++) { P = GeoMap.pt(road.a[i * 2], road.a[i * 2 + 1]); c.lineTo(P[0], P[1]); }
    P = GeoMap.pt(q[0], q[1]); c.lineTo(P[0], P[1]);
  }
  function round(x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function pill(text, x, y, o) {
    o = o || {}; var f = (o.size || 15) * o.k; c.font = '800 ' + (o.it ? 'italic ' : '') + f + 'px "Exo 2",Arial,sans-serif'; if (o.it) c.font = 'italic 900 ' + f + 'px "Exo 2",Arial,sans-serif';
    var w = c.measureText(text).width + f * 1.5, h = f * 1.85; c.save(); c.shadowColor = 'rgba(80,10,25,.22)'; c.shadowBlur = 10; c.shadowOffsetY = 3; c.fillStyle = o.bg || '#fff'; round(x - w / 2, y - h / 2, w, h, h / 2); c.fill(); c.restore();
    c.fillStyle = o.color || '#212429'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y + f * .06); return w;
  }
  function pin(x, y, k, name, up) {
    var r = 21 * k, h = 37 * k; y -= up; c.save(); c.translate(x, y); c.shadowColor = 'rgba(80,10,25,.35)'; c.shadowBlur = 12; c.shadowOffsetY = 4; c.fillStyle = '#E3000F';
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-r * .35, -h * .42, -r, -h * .55, -r, -h); c.arc(0, -h, r, Math.PI, 0); c.bezierCurveTo(r, -h * .55, r * .35, -h * .42, 0, 0); c.fill(); c.restore();
    c.lineWidth = 2.5 * k; c.strokeStyle = '#fff'; c.beginPath(); c.arc(x, y - h, r - 3.2 * k, 0, 7); c.stroke(); var im = pics['i' + name]; if (im && im.complete && im.naturalWidth) c.drawImage(im, x - r * .56, y - h - r * .56, r * 1.12, r * 1.12);
  }
  function hatOn(k) { // Santa hat on the cab, drawn at the origin = middle of the roof
    c.save(); c.scale(k, k); c.fillStyle = '#D0000E'; c.beginPath(); c.moveTo(-11, -2); c.quadraticCurveTo(-8, -17, 5, -18); c.quadraticCurveTo(16, -19, 19, -7); c.quadraticCurveTo(13, -11, 11, -2); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(19, -5, 3.6, 0, 7); c.fill(); round(-13, -4.5, 26, 6.5, 3.2); c.fill(); c.restore();
  }
  function truckAt() { // place on the screen: on the road, or behind the city when the guess was too big
    var r = S.road; if (!r) return null; var p = r.pos(S.km), d = r.dir(S.km, Math.min(26, r.km * .09)), P = GeoMap.pt(p[0], p[1]);
    if (S.extra) { var e = S.extraDir || d; P = [P[0] + e[0] * S.extra, P[1] + e[1] * S.extra]; d = e; }
    return { x: P[0], y: P[1], d: d };
  }
  function draw(t, dt) {
    if (!cv) return; c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, VW, VH); var k = clamp(U, .8, 1.25) * (PHONE ? .82 : 1), i;
    drawCars(dt); var r = S.road;
    for (i = 0; i < S.done.length; i++) { line(S.done[i], 0, S.done[i].km); c.lineWidth = 7 * k; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = 'rgba(255,255,255,.75)'; c.setLineDash([]); c.stroke(); c.lineWidth = 3.4 * k; c.strokeStyle = 'rgba(227,0,15,.45)'; c.stroke(); }
    if (S.demo) drawDemo(t, dt, k);
    if (!r) return; c.lineCap = c.lineJoin = 'round';
    /* the ring: how far the truck gets on a normal road. Soft edge, because some roads are straighter and some are not */
    if (S.ring > .01) {
      var o = GeoMap.pt(r.start[0], r.start[1]), R = S.ringKm / ROADS * GeoMap.cam.s, soft = c.createRadialGradient(o[0], o[1], R * .72, o[0], o[1], R * 1.12 + 1); soft.addColorStop(0, 'rgba(227,0,15,.06)'); soft.addColorStop(.7, 'rgba(227,0,15,.19)'); soft.addColorStop(1, 'rgba(227,0,15,0)'); c.globalAlpha = S.ring; c.beginPath(); c.arc(o[0], o[1], R * 1.12 + 1, 0, 7); c.fillStyle = soft; c.fill(); c.beginPath(); c.arc(o[0], o[1], R, 0, 7);
      dash -= dt * 14; c.setLineDash([9 * k, 7 * k]); c.lineDashOffset = dash; c.lineWidth = 2.4 * k; c.strokeStyle = 'rgba(227,0,15,.85)'; c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    }
    /* road */
    c.globalAlpha = S.roadA === undefined ? 1 : S.roadA; line(r, 0, r.km); c.lineWidth = 10 * k; c.strokeStyle = '#fff'; c.stroke();
    c.setLineDash([.1, 10 * k]); c.lineDashOffset = -t * 9; c.lineWidth = 4.6 * k; c.strokeStyle = '#E3000F'; c.stroke(); c.setLineDash([]);
    if (S.km > .5) { line(r, 0, S.km); c.lineWidth = 5 * k; c.strokeStyle = '#E3000F'; c.stroke(); } c.globalAlpha = 1;
    /* cities */
    var A = GeoMap.pt(r.start[0], r.start[1]), B = GeoMap.pt(r.end[0], r.end[1]); c.beginPath(); c.arc(A[0], A[1], 7 * k, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 3.4 * k; c.strokeStyle = '#212429'; c.stroke();
    var ya = A[1] < B[1] && Math.abs(A[1] - B[1]) > 60 && S.truck < .5 ? -1 : 1; pill(r.from, A[0], A[1] + 25 * k * ya, { k: k, size: 14 });
    if (S.dest > .01) { c.globalAlpha = clamp(S.dest * 1.5, 0, 1); pill(r.to, B[0], B[1] + 25 * k, { k: k, size: 17, bg: '#212429', color: '#fff' }); pin(B[0], B[1], k * lerp(.4, 1, ease.back(clamp(S.dest, 0, 1))), r.to, (CALM ? 0 : Math.abs(Math.sin(t * 2.4)) * 7 * k) + S.pinHop); c.globalAlpha = 1; }
    /* knob on the ring: it looks for a place that can be seen */
    if (S.knob > .01 && S.ring > .01 && !S.hide) {
      var seen = true;
      if (!S.held && S.view) {
        var V = S.view, a, fits = function (q) { var x = A[0] + Math.cos(q) * R, y = A[1] + Math.sin(q) * R; return x > V[0] - 40 && x < V[2] + 40 && y > V[1] - 8 && y < V[3] + 40 && (Math.abs(x - B[0]) > 86 * k || y < B[1] - 76 * k || y > B[1] + 58 * k); };
        var find = function () { for (var j = 0; j < 63; j++) { if (fits(S.angT + j * .05)) return S.angT + j * .05; if (fits(S.angT - j * .05)) return S.angT - j * .05; } return null; };
        a = find(); seen = a !== null; if (!seen) a = S.angT; S.ang += (a - S.ang) * Math.min(1, dt * 9); // no free place: the handle hides
      }
      var X = A[0] + Math.cos(S.ang) * R, Y = A[1] + Math.sin(S.ang) * R; S.knobAt = [X, Y]; S.knobSeen += ((seen ? 1 : 0) - S.knobSeen) * Math.min(1, dt * 10); c.globalAlpha = S.knob * clamp(S.knobSeen, 0, 1); c.save(); c.shadowColor = 'rgba(80,10,25,.35)'; c.shadowBlur = 10; c.shadowOffsetY = 3; c.beginPath(); c.arc(X, Y, 13 * k * (1 + (CALM ? 0 : .07 * Math.sin(t * 5))), 0, 7); c.fillStyle = '#E3000F'; c.fill(); c.restore();
      c.strokeStyle = '#fff'; c.lineWidth = 2.6 * k; c.save(); c.translate(X, Y); c.rotate(S.ang); c.beginPath(); c.moveTo(-3 * k, -4 * k); c.lineTo(-7 * k, 0); c.lineTo(-3 * k, 4 * k); c.moveTo(3 * k, -4 * k); c.lineTo(7 * k, 0); c.lineTo(3 * k, 4 * k); c.stroke(); c.restore();
      var side = S.view && X < S.view[0] + 40 ? 1 : X > VW - 92 * k ? -1 : Math.cos(S.ang), lx = X + side * 48 * k, ly = Y + (Math.abs(side) === 1 ? 0 : Math.sin(S.ang) * 34 * k); pill(Math.round(S.guess) + ' km', lx, ly, { k: k, size: 16, bg: '#E3000F', color: '#fff', it: true }); c.globalAlpha = 1;
    }
    drawTruck(t, dt, k); 
  }
  /* start screen: our trucks are already on the road */
  function drawDemo(t, dt, k) {
    S.demo.forEach(function (m) { m.roads.forEach(function (r) { line(r, 0, r.km); c.lineCap = c.lineJoin = 'round'; c.lineWidth = 7 * k; c.strokeStyle = 'rgba(255,255,255,.8)'; c.stroke(); c.lineWidth = 2.8 * k; c.strokeStyle = 'rgba(227,0,15,.55)'; c.stroke(); }); });
    S.demo.forEach(function (m, i) {
      var r = m.roads[m.leg || 0]; if (!CALM) m.km += m.v * dt; if (m.km >= r.km) { m.km = 0; m.leg = ((m.leg || 0) + 1) % 5; r = m.roads[m.leg]; }
      var p = r.pos(m.km), d = r.dir(m.km, 20), P = GeoMap.pt(p[0], p[1]), w = 84 * k, h = w * 248 / 831; if (Math.abs(d[0]) > .2) m.flip = d[0] > 0 ? 1 : -1; var im = m.flip > 0 ? pics.r : pics.l; if (!im.complete || !im.naturalWidth) return;
      c.save(); c.translate(P[0], P[1] + 4 * k); c.fillStyle = 'rgba(80,20,35,.22)'; c.beginPath(); c.ellipse(0, 0, w * .46, 3.4 * k, 0, 0, 7); c.fill(); c.rotate(clamp(Math.atan2(d[1], Math.abs(d[0]) + .35) * .4, -.2, .2) * m.flip); c.drawImage(im, -w / 2, -h + Math.sin(t * 30 + i) * .4, w, h); c.translate(m.flip * w * .395, -h * .925); c.scale(m.flip, 1); hatOn(k * .52); c.restore();
    });
  }
  function drawTruck(t, dt, k) {
    var T = truckAt(); if (!T || S.truck < .01) return; var w = 128 * k, h = w * 248 / 831, d = T.d;
    if (Math.abs(d[0]) > .16) { var f = d[0] >= 0 ? 1 : -1; if (S.lock) f = S.lock; if (f !== S.flip) S.flip = f; }
    var tilt = clamp(Math.atan2(d[1], Math.abs(d[0]) + .35) * .45, -.24, .24) * S.flip; S.tilt += (tilt - S.tilt) * Math.min(1, dt * 7); var bob = S.move ? Math.sin(t * 31) * .7 * k : 0;
    S.at = [T.x, T.y - h * .5]; 
    /* snow dust */
    if (S.move && !CALM) { if (Math.random() < .75) puffs.push({ x: T.x - S.flip * w * .42, y: T.y - 1, vx: -S.flip * rnd(8, 34), vy: rnd(-20, -4), r: rnd(2, 4.5) * k, a: .95 }); }
    for (var i = puffs.length - 1; i >= 0; i--) { var p = puffs[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.r += 9 * dt; p.a -= 1.5 * dt; if (p.a <= 0) { puffs.splice(i, 1); continue; } c.globalAlpha = p.a * .8; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fillStyle = '#fff'; c.fill(); }
    c.globalAlpha = clamp(S.truck * 1.4, 0, 1);
    /* reindeer pull when the fuel is gone */
    if (S.deer > .01 && pics.deer.complete) {
      c.globalAlpha = S.deer; var dh = 66 * k, dw = dh * 560 / 553; c.strokeStyle = '#7a1520'; c.lineWidth = 2 * k; c.beginPath(); c.moveTo(T.x + S.flip * w * .47, T.y - h * .35); c.lineTo(T.x + S.flip * (w * .5 + 110 * k), T.y - dh * .52); c.stroke();
      [[34, -5], [58, 3], [104, -1]].forEach(function (q, j) { var g = S.move ? Math.sin(t * 15 + j * 1.9) : 0; c.save(); c.translate(T.x + S.flip * (w * .5 + q[0] * k), T.y + q[1] * k - Math.abs(g) * 5 * k); c.scale(S.flip, 1); c.rotate(g * .07); c.drawImage(pics.deer, -dw * .5, -dh, dw, dh); c.restore(); }); c.globalAlpha = 1;
    }
    var drop = (1 - ease.back(clamp(S.truck, 0, 1))) * -120 * k; c.save(); c.translate(T.x, T.y + 5 * k); c.globalAlpha = clamp(S.truck * 1.4, 0, 1);
    c.fillStyle = 'rgba(80,20,35,.25)'; c.beginPath(); c.ellipse(0, 0, w * .47, 4.5 * k, 0, 0, 7); c.fill(); c.translate(0, drop - S.hop + bob); c.rotate(S.tilt); var im = S.flip > 0 ? pics.r : pics.l;
    if (im.complete && im.naturalWidth) c.drawImage(im, -w / 2, -h, w, h); c.translate(S.flip * w * .395, -h * .925); c.scale(S.flip, 1); hatOn(k * .8); c.restore(); c.globalAlpha = 1;
    if (S.flagA > .01) { c.globalAlpha = S.flagA; pill(S.flag, clamp(T.x, 70 * k, VW - 70 * k), T.y - h - 34 * k - S.hop, { k: k, size: 19, bg: '#212429', color: '#fff', it: true }); c.globalAlpha = 1; }
  }
  return { S: S, load: load, resize: resize, draw: draw, traffic: traffic, truckAt: truckAt, pics: pics };
})();

/* Sound: the start card has its own quiet tune, the game has music in two layers; Santa's voice, small chimes. It starts with the first click on the page; the round button switches everything off */
var Snd = (function () {
  var A = null, out, vox, mus, low, gA, gB, gL, big, start = null, me = { on: store.get('sound', true) !== false }, eng = null, last = {}, buf = {}, song = null, tune = null, place = '', mood = 'calm', talk = [], duck = 0, asked = false, guest = false, V = VOICE, M = .42, ML = .4;
  function gain(v, to) { var g = A.createGain(); g.gain.value = v; g.connect(to); return g; }
  function ctx() {
    if (!A) {
      var K = window.AudioContext || window.webkitAudioContext; if (!K) return null; A = new K(); var c = A.createDynamicsCompressor(); c.threshold.value = -12; c.ratio.value = 5; c.connect(A.destination);
      out = gain(.5, c); vox = gain(.8, c); big = gain(.95, c); low = A.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 18000; low.connect(c); mus = gain(0, low); gA = gain(1, mus); gB = gain(0, mus); gL = gain(0, low);
    }
    if (A.state !== 'running') { var p = A.resume(); if (p && p.catch) p.catch(function () { /* needs a click first */ }); } return A;
  }
  function to(p, v, tau) { var t = A.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tau); }
  /* the files are unpacked while the start card is open */
  me.unpack = function () {
    if (asked || !window.SOUNDS) return; asked = true; var K = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!K) return;
    ['lobby', 'boot', 'horn', 'voice', 'base', 'drive'].forEach(function (n) {
      try { var a = bytes(SOUNDS[n]); SOUNDS[n] = ''; var p = new K(n === 'base' || n === 'lobby' ? 2 : 1, 1, 48000).decodeAudioData(a.buffer, function (x) { buf[n] = x; music(); }, function () { /* the game works without it */ }); if (p && p.catch) p.catch(function () { /* same */ }); } catch (e) { /* no sound is no problem */ }
    });
  };
  /* ---------- music ---------- */
  function loop(n, q, node, t) { var s = A.createBufferSource(), g = gain(1, node); s.buffer = buf[n]; s.loop = true; s.loopStart = q[0]; s.loopEnd = q[0] + q[1]; s.connect(g); s.start(t, q[0]); return [s, g]; }
  function fade(L) { var t = A.currentTime; (L || []).forEach(function (q) { q[1].gain.setTargetAtTime(0, t, .22); q[0].stop(t + 1.6); }); }
  function music() { // the start card has its own tune
    if (!me.on || !A) return; var t = A.currentTime + .08;
    if (place === 'lobby' && !tune && buf.lobby) { tune = [loop('lobby', V.lobby, gL, t)]; mix(.5); }
    if (place === 'game' && !song && buf.base && buf.drive) { song = [loop('base', V.loop, gA, t), loop('drive', V.loop, gB, t)]; mix(.5); }
  }
  function mix(tau) { if (!A) return; to(mus.gain, me.on && place === 'game' ? M * (mood === 'film' ? 0 : mood === 'soft' ? .55 : mood === 'form' ? .7 : 1) * (duck ? .62 : 1) : 0, tau || .18); to(gL.gain, me.on && place === 'lobby' ? ML * (mood === 'film' ? 0 : mood === 'soft' ? .6 : 1) * (duck ? .55 : 1) : 0, tau || .18); to(gB.gain, mood === 'drive' ? 1.3 : 0, mood === 'drive' ? .1 : .45); to(low.frequency, mood === 'soft' ? 620 : 18000, .12); }
  me.mood = function (m) { if (m === mood) return; mood = m; mix(); }; // calm, drive, form, soft (a window is open), film (silence)
  /* lobby = the start card, game = everything after it, '' = quiet. The other tune fades out and begins again next time */
  me.place = function (p) {
    if (p === place) return; place = p; if (!A && !(me.on && p && ctx())) return; if (me.on && p) ctx(); mix(p ? .3 : .12);
    if (p !== 'lobby') { fade(tune); tune = null; } if (p !== 'game') { fade(song); song = null; } if (me.on) { me.unpack(); music(); }
  };
  /* the first click anywhere: from now on the page may make sounds */
  me.wake = function () { if (me.on && ctx()) me.unpack(); };
  me.awake = function () { return !me.on || !!A && A.state === 'running'; };
  /* key, starter, engine, logo: one recording that belongs to the start animation */
  me.boot = function () { if (!me.on || !ctx()) return; me.unpack(); var t0 = performance.now(); (function go() { var d = (performance.now() - t0) / 1000; if (!buf.boot) { if (d < 1) setTimeout(go, 30); return; } var g = gain(1, big), q = V.boot.boot, x = A.createBufferSource(); x.buffer = buf.boot; x.connect(g); x.start(A.currentTime + .01, q[0] + d, q[1] - d); start = [x, g]; })(); };
  me.bootEnd = function () { if (!start) return; var t = A.currentTime; start[1].gain.setTargetAtTime(0, t, .07); start[0].stop(t + .5); start = null; };
  /* ---------- pieces of the voice file ---------- */
  function piece(p, o) {
    o = o || {}; var B = o.buf ? buf[o.buf] : buf.voice; if (!B || !p) return 0; var s = A.createBufferSource(), g = A.createGain(), t = A.currentTime + (o.at || 0), r = o.rate || 1, d = (p[1] + (o.cut ? 0 : .04)) / r, v = o.vol || 1; s.buffer = B; s.playbackRate.value = r;
    if (o.cut) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .018); g.gain.setValueAtTime(v, t + Math.max(.02, d - .05)); g.gain.linearRampToValueAtTime(0, t + d); } else g.gain.value = v;
    s.connect(g); g.connect(o.to || vox); s.start(t, Math.max(0, p[0] - (o.cut ? 0 : .015)), p[1] + (o.cut ? .01 : .055)); if (!o.to) talk.push([s, g]); return d;
  }
  function hush() { var t = A.currentTime; talk.forEach(function (q) { try { q[1].gain.cancelScheduledValues(t); q[1].gain.setTargetAtTime(0, t, .02); q[0].stop(t + .12); } catch (e) { /* over already */ } }); talk = []; }
  var laugh = 0, LINES = [[/^ho ho ho! look/i, ['laugh1', 'look']], [/^ho ho ho! that/i, ['laugh2', 'tickles']], [/^ho ho ho/i, 'laugh'], [/^your turn/i, 'turn'], [/^hold on/i, 'hold'], [/^here we go/i, 'here'], [/^too far/i, 'toofar'], [/^stop! we/i, 'stop'], [/^stop/i, 'stop1'], [/^wow! perfect/i, ['wow', 'perfect']], [/^wow/i, 'wow'], [/^perfect/i, 'perfect'], [/^very good/i, 'verygood'], [/^not bad/i, 'notbad'], [/^nobody is/i, 'nobody'], [/^full/i, 'full'], [/^catch/i, 'catch'], [/^sorry/i, 'sorry'], [/^oops/i, 'oops'], [/^hey! come/i, 'comeback'], [/^i can still/i, 'still'], [/^happy new/i, 'year'], [/^honk/i, 'honk'], [/^no problem/i, 'problem'], [/^one more/i, 'box'], [/^merry/i, 'merry']];
  me.speak = function (text) { // the words we have in his voice; the rest he only mumbles
    if (!me.on || document.hidden || !A || !buf.voice) return; hush(); var i, n, t = 0, d; for (i = 0; i < LINES.length && !n; i++) if (LINES[i][0].test(text)) n = LINES[i][1]; if (n === 'laugh') n = laugh++ % 2 ? 'laugh1' : 'laugh2';
    if (n) (typeof n === 'string' ? [n] : n).forEach(function (k) { t += piece(V[k], { at: t }) + .06; });
    else { var q = V._, k0 = -1, k, m = clamp(Math.round(text.length / 12), 2, 5); for (i = 0; i < m; i++) { do k = Math.floor(Math.random() * q.length); while (k === k0); k0 = k; d = piece(q[k], { at: t, rate: rnd(.72, .88), vol: .34 * (1 - i / m * .35), cut: 1 }); t += d * .9 + rnd(0, .03); } }
    duck = n ? 1 : 0; mix(.06); clearTimeout(me.dt); me.dt = setTimeout(function () { duck = 0; mix(.3); }, t * 1000 + 120);
  };
  me.hush = function () { if (A) hush(); };
  /* ---------- small sounds ---------- */
  function tone(f, t, d, v, type, f2) { var o = A.createOscillator(), g = A.createGain(), n = A.currentTime + t; o.type = type || 'sine'; o.frequency.setValueAtTime(f, n); if (f2) o.frequency.exponentialRampToValueAtTime(f2, n + d); g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(v, n + .008); g.gain.exponentialRampToValueAtTime(.0008, n + d); o.connect(g); g.connect(out); o.start(n); o.stop(n + d + .03); }
  function noise(t, d, v, f, q, type, f2) { var n = A.currentTime + t, L = Math.max(1, Math.floor(A.sampleRate * d)), b = A.createBuffer(1, L, A.sampleRate), x = b.getChannelData(0), i; for (i = 0; i < L; i++) x[i] = Math.random() * 2 - 1; var s = A.createBufferSource(), fl = A.createBiquadFilter(), g = A.createGain(); s.buffer = b; fl.type = type || 'bandpass'; fl.frequency.setValueAtTime(f, n); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, n + d); fl.Q.value = q || 1; g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0008, n + d); s.connect(fl); fl.connect(g); g.connect(out); s.start(n); }
  function chime(n, v, at, rate) { return piece(V[n], { to: out, vol: v, at: at, rate: rate }); }
  var HL = .34, TL = .22; var pipe = null; /* how loud: both stay behind the music */ function blow(n, v, at) { // one horn on the roof: a new signal cuts the old one off
    if (!buf.horn) return; var q = V.horn[n], t = A.currentTime, s = A.createBufferSource(), g = gain(v, big); if (pipe) { pipe[1].gain.setTargetAtTime(0, t + at, .03); try { pipe[0].stop(t + at + .2); } catch (e) { /* over already */ } }
    s.buffer = buf.horn; s.connect(g); s.start(t + at, q[0] - .01, q[1] + .04); pipe = [s, g];
  }
  var S = {
    tick: function (v) { tone(430 + (v || 0) * .5, 0, .045, .07, 'triangle'); },
    tap: function () { tone(420, 0, .09, .16, 'triangle', 640); },
    press: function () { tone(300, 0, .07, .3, 'triangle', 170); noise(0, .03, .2, 1800, 1); },
    pop: function () { tone(330, 0, .12, .25, 'sine', 760); },
    boing: function () { tone(150, 0, .2, .3, 'triangle', 460); tone(300, .1, .24, .12, 'sine', 620); },
    land: function () { noise(0, .1, .35, 160, .8, 'lowpass'); tone(95, 0, .14, .4, 'sine', 55); },
    box: function () { noise(0, .09, .3, 240, 1.2); tone(150, 0, .12, .35, 'sine', 80); },
    stamp: function () { noise(0, .08, .6, 300, .7, 'lowpass'); tone(120, 0, .2, .6, 'sine', 48); },
    deer: function () { piece(V.boot[Math.random() < .5 ? 'deer1' : 'deer2'], { buf: 'boot', to: big, vol: .9 }); },
    count: function (v) { tone(v ? 988 : 659, 0, v ? .4 : .16, .22, 'sine'); tone(v ? 1976 : 1318, 0, .1, .05, 'triangle'); },
    /* a real truck horn, soft and from some distance (audio/horn_cut.py): horn = two short signals, toot = one, honk = Santa pulls the cord first */
    horn: function () { blow('horn', HL, 0); }, toot: function () { blow('toot', TL, 0); }, honk: function () { blow('horn', HL, .3); },
    jing: function () { chime('jing', .8, 0, 1); chime('jing', .5, .13, 1.05); },
    bells: function () { for (var i = 0; i < 6; i++) chime('jing', i % 2 ? .45 : .8, i * .15, i % 2 ? 1.04 : 1); },
    ride: function () { for (var i = 0; i < 22; i++) chime('jing', (i % 2 ? .4 : .7) * Math.sin((i + 1) / 23 * Math.PI), i * .17, i % 2 ? 1.04 : 1); },
    hoof: function () { for (var i = 0; i < 24; i++) { var t = Math.floor(i / 3) * .36 + [0, .09, .19][i % 3], v = .5 * Math.sin((i + 1) / 25 * Math.PI); noise(t, .05, v, i % 3 === 2 ? 700 : 1050, 4); } for (i = 0; i < 9; i++) chime('jing', .5 * Math.sin((i + 1) / 10 * Math.PI), i * .33); },
    win: function () { chime('win', .95); }, ok: function () { chime('ok', .9); }, low: function () { chime('low', .8); }, fan: function () { chime('fan', .8); },
    boom: function () { noise(0, .5, .22, 900, .6, 'lowpass', 90); },
    splat: function () { noise(0, .16, .5, 700, .7, 'lowpass', 160); },
    whoosh: function () { noise(0, .45, .16, 500, 1.2, 'bandpass', 2200); },
    spin: function () { [0, .22, .44].forEach(function (t, i) { noise(t, .3, .2, 420 + i * 160, 1.4, 'bandpass', 1900 + i * 300); }); },
    wind: function () { [0, .7, 1.4, 2.1].forEach(function (t, i) { noise(t, 1.5, .3, 380 + i % 2 * 260, 2.2, 'bandpass', i % 2 ? 420 : 900); }); },
    thuds: function () { for (var i = 0; i < 9; i++) { var t = .55 + i * .16 + Math.random() * .1; noise(t, .08, .22, 220 + Math.random() * 200, 1.1); tone(120 + Math.random() * 60, t, .1, .2, 'sine', 70); } },
    door: function () { noise(0, .5, .2, 320, 1.4, 'bandpass', 140); tone(70, .46, .22, .5, 'sine', 45); },
    beep: function () { [0, .34, .68].forEach(function (t) { tone(1050, t, .17, .07, 'square'); }); }
  };
  me.play = function (n, v) { if (!me.on || document.hidden || !ctx()) return; var t = A.currentTime; if (last[n] && t - last[n] < (n === 'tick' ? .05 : .07)) return; last[n] = t; try { S[n](v); } catch (e) { /* no sound is no problem */ } };
  me.engine = function (on) {
    if (!on && eng) { var e = eng, m = A.currentTime; eng = null; e[2].gain.cancelScheduledValues(m); e[2].gain.setTargetAtTime(0, m, .1); e[0].stop(m + .6); e[1].stop(m + .6); }
    if (!on || eng || !me.on || !ctx()) return; var n = A.currentTime, o = A.createOscillator(), o2 = A.createOscillator(), f = A.createBiquadFilter(), g = A.createGain(); o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(48, n); o.frequency.linearRampToValueAtTime(92, n + .9); o2.frequency.setValueAtTime(24, n); o2.frequency.linearRampToValueAtTime(46, n + .9); f.type = 'lowpass'; f.frequency.value = 260; g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(.16, n + .25); o.connect(f); o2.connect(f); f.connect(g); g.connect(out); o.start(); o2.start(); eng = [o, o2, g];
  };
  me.toggle = function (v) {
    me.on = v === undefined ? !me.on : v; store.set('sound', me.on);
    if (me.on) { if (ctx()) { me.unpack(); music(); mix(.2); me.play('bells'); } } else if (A) { me.engine(false); hush(); mix(.04); setTimeout(function () { if (!me.on) A.suspend(); }, 260); } return me.on;
  };
  document.addEventListener('visibilitychange', function () { if (!A) return; if (document.hidden) A.suspend(); else if (me.on || guest) A.resume(); });
  /* our own film player borrows the sound card, also when the sounds of the game are off */
  me.room = function () { guest = true; return ctx(); };
  me.free = function () { guest = false; if (A && !me.on) A.suspend(); };
  me.state = function () { return { on: me.on, ctx: A && A.state, song: !!song, tune: !!tune, place: place, mood: mood, ready: Object.keys(buf).join() }; };
  return me;
})();
window.Snd = Snd;

/* A film without <video>. Some windows (a preview inside another program) let a page draw and make sounds, but play no video files.
   Here the browser unpacks the pictures one by one (WebCodecs), we draw them on a canvas, and the sound runs like our music.
   The canvas behaves like a <video>: play, pause, currentTime, muted and the same events. X = list of the pictures, made by build.py */
function Reel(data, X, loop) {
  var c = document.createElement('canvas'), g = c.getContext('2d'), end = X.n / X.fps, q = [], dec = null, gen = 0, feed = 0, done = false, on = false, want = false, first = true, over = false, bad = false, soft = false, raf = 0, asked = 0, from = 0, t0 = 0, seen = 0, beat = 0, saidT = 0, A = null, sound = null, node = null, vol = null, silent = !!loop, desc = bytes(X.desc), pos = [], key = {}, p = 0;
  X.size.forEach(function (s, i) { p += X.gap[i]; pos.push(p); p += s; }); X.keys.forEach(function (i) { key[i] = 1; }); c.width = X.w; c.height = X.h;
  function setup() { var o = { codec: X.codec, codedWidth: X.w + 15 & ~15, codedHeight: X.h + 15 & ~15, description: desc }; if (soft) o.hardwareAcceleration = 'prefer-software'; return o; }
  function say(n) { c.dispatchEvent(new Event(n)); }
  function fail(e) { if (bad) return; if (!soft && dec) { soft = true; var was = on || want; stop(); open(from); if (was) { ask(); } return; } bad = true; c.why = String(e && e.name || e || 'no decoder'); stop(); shut(); say('error'); } // the second try is without the graphics card
  function clock() { return node ? A.currentTime : performance.now() / 1000; }
  function time() { return on ? from + clock() - t0 : from; }
  function shut() { gen++; q.forEach(function (f) { f.close(); }); q = []; if (dec && dec.state !== 'closed') dec.close(); }
  /* a new decoder that begins at the last full picture before the second t */
  function open(t) {
    var my, k = 0; shut(); my = gen; X.keys.forEach(function (i) { if (X.at[i] / X.fps <= t + .001) k = i; }); feed = k; done = false;
    dec = new VideoDecoder({ output: function (f) { if (my === gen) q.push(f); else f.close(); }, error: function (e) { if (my === gen) fail(e); } });
    try { dec.configure(setup()); } catch (e) { fail(e); }
  }
  function pump() {
    try {
      for (var m = 0; m < 12 && dec.state === 'configured' && dec.decodeQueueSize < 6 && q.length < 4 && (loop || feed < X.n); m++) { var j = feed++, i = j % X.n; dec.decode(new EncodedVideoChunk({ type: key[i] ? 'key' : 'delta', timestamp: Math.round((X.at[i] + j - i) / X.fps * 1e6), data: data.subarray(pos[i], pos[i] + X.size[i]) })); }
      if (!loop && feed >= X.n && !done && dec.state === 'configured') { done = true; dec.flush().catch(function () { /* closed by a jump */ }); }
    } catch (e) { fail(e); }
  }
  function draw() { // the newest picture whose time has come
    var t = time() - (node && A.outputLatency || 0), f = null; while (q.length && (q[0].timestamp <= t * 1e6 + 4000 || first && !f)) { if (f) f.close(); f = q.shift(); if (first) break; }
    if (!f) return; g.drawImage(f, 0, 0, X.w, X.h); f.close(); if (first) { first = false; say('loadeddata'); }
  }
  function begin() { // the first pictures are there: the clock and the sound start together
    on = true; want = false; if (!silent && sound && A.state === 'running' && from < sound.duration) { node = A.createBufferSource(); node.buffer = sound; node.connect(vol); node.start(0, from); } t0 = clock(); seen = from; beat = performance.now(); say('playing');
  }
  function stop() { from = Math.min(time(), loop ? Infinity : end); on = want = false; if (node) { try { node.stop(); } catch (e) { /* not started yet */ } node.disconnect(); node = null; } }
  function again() { if (!on || node || silent || !sound) return; stop(); ask(); } // the sound comes in while the film runs
  function ask() { want = true; asked = performance.now(); if (!raf) raf = requestAnimationFrame(tick); }
  function tick() {
    raf = 0; if (!on && !want || bad) return; raf = requestAnimationFrame(tick); var now = performance.now(), late = now - beat > 500 && !node; beat = now;
    if (on && (late || loop && !first && !c.offsetWidth)) { from = seen; t0 = clock(); if (!c.offsetWidth) return; } // nobody looked: go on from the same picture
    pump(); if (want && !q.length && now - asked > 2500) { asked = now; fail('silent'); return; } if (want && (q.length > 2 || done && q.length)) begin(); if (!on) return; draw(); var t = seen = time();
    if (t - saidT > .2 || t < saidT) { saidT = t; say('timeupdate'); }
    if (!loop && t >= end) { stop(); from = end; over = true; say('timeupdate'); say('ended'); }
  }
  function ears() { // our own sound, from the same file
    if (A || loop) return; A = Snd.room(); if (!A) return; vol = A.createGain(); vol.connect(A.destination);
    try { var p = A.decodeAudioData(data.slice().buffer, function (b) { sound = b; again(); }, function () { /* the film runs without its sound */ }); if (p && p.catch) p.catch(function () { /* same */ }); } catch (e) { /* same */ }
  }
  c.play = function () { if (bad) return Promise.reject(new Error('no film')); if (on || want) return Promise.resolve(); if (over || !loop && from >= end - .05) { over = false; from = 0; open(0); } else if (!dec) open(from); ask(); return Promise.resolve(); };
  c.pause = function () { var was = on || want; stop(); if (was) say('pause'); };
  c.load = function () { /* everything is here already */ };
  Object.defineProperties(c, {
    currentTime: { get: function () { return loop ? time() % end : Math.min(time(), end); }, set: function (t) { var was = on || want; stop(); over = false; from = clamp(t, 0, end); saidT = 0; first = !was; open(from); if (was) { ask(); } } },
    duration: { get: function () { return end; } }, paused: { get: function () { return !on && !want; } }, ended: { get: function () { return over; } }, videoWidth: { get: function () { return X.w; } }, readyState: { get: function () { return first ? 1 : 4; } },
    muted: { get: function () { return silent; }, set: function (m) { silent = !!m; if (loop) return; if (!silent) { ears(); if (A && A.state !== 'running') A.resume().then(again, function () { /* no sound then */ }); else again(); } if (vol) vol.gain.value = silent ? 0 : 1; } }
  });
  if (!window.VideoDecoder) { bad = true; c.why = 'none'; setTimeout(function () { say('error'); }, 0); } else VideoDecoder.isConfigSupported(setup()).then(function (r) { if (!r.supported) { soft = true; fail('H.264'); } else { if (!silent) ears(); if (!dec) open(from); } }, fail);
  return c;
}

/* Snow, fireworks, confetti, flying things. One canvas above the whole page */
var Fx = (function () {
  var cv, c, D = 1, P = [], snow = [], pics = {}, me = { wind: 0, storm: 0 };
  var GOLD = ['#FFD56B', '#FFE9A8', '#FFFFFF', '#FF3B47', '#E3000F'];
  me.load = function () { cv = $('#fx'); c = cv.getContext('2d'); ['deer.webp', 'sleigh.webp'].forEach(function (n) { var i = new Image(); i.src = ASSET(n); pics[n.split('.')[0]] = i; }); };
  me.resize = function () { D = Math.min(LITE ? 1 : 1.5, window.devicePixelRatio || 1); cv.width = Math.round(VW * D); cv.height = Math.round(VH * D); var n = CALM ? 0 : LITE ? 16 : Math.round(clamp(VW * VH / 21000, 22, 80)); while (snow.length < n) snow.push(flake(true)); snow.length = n; };
  function flake(any) { return { x: rnd(0, VW), y: any ? rnd(-20, VH) : -10, r: rnd(1.3, 4), v: rnd(22, 58), p: rnd(0, 6), a: rnd(.65, 1) }; }
  me.boom = function (x, y, size, cols) { // one firework
    if (CALM) return; size = size || 1; cols = cols || pick([['#FF3B47', '#FFB3B8', '#fff'], ['#FFD56B', '#fff', '#FFB020'], ['#fff', '#FFE9A8', '#FF6A73']]); var n = Math.round((LITE ? 26 : 64) * Math.sqrt(size)), i;
    for (i = 0; i < n; i++) { var a = i / n * 6.283 + rnd(-.04, .04), v = rnd(.72, 1) * 215 * size * (i % 3 ? 1 : .6); P.push({ k: 0, x: x, y: y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 70, f: 1.7, l: rnd(.9, 1.5), t: 0, s: rnd(1.5, 2.6) * Math.sqrt(size), c: pick(cols) }); }
    P.push({ k: 3, x: x, y: y, vx: 0, vy: 0, g: 0, f: 0, l: .28, t: 0, s: 90 * size, c: cols[0] });
  };
  /* several fireworks; a big show makes it night on the map for a moment */
  var LIGHT = [['#E3000F', '#FF4B55', '#A80010'], ['#E9A23B', '#F2B93F', '#E3000F'], ['#A80010', '#E3000F', '#E9A23B']], nightT;
  me.show = function (n, box) {
    if (CALM) return; var i = 0, night = n >= 5; if (night) { document.body.classList.add('night'); clearTimeout(nightT); nightT = setTimeout(function () { document.body.classList.remove('night'); }, n * 300 + 1100); }
    setTimeout(function f() { if (i++ >= n) return; me.boom(rnd(box[0], box[2]), rnd(box[1], box[3]), night ? rnd(.85, 1.6) : rnd(.6, 1), night ? null : pick(LIGHT)); Snd.play('boom'); setTimeout(f, rnd(170, 420)); }, night ? 260 : 0);
  };
  me.day = function () { clearTimeout(nightT); document.body.classList.remove('night'); };
  me.confetti = function (x, y, n) { if (CALM) return; for (var i = 0; i < n; i++) { var a = rnd(-2.6, -.5), v = rnd(180, 620); P.push({ k: 1, x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 620, f: 1.4, l: rnd(1.4, 2.6), t: 0, s: rnd(5, 10), c: pick(GOLD), r: rnd(0, 6), vr: rnd(-9, 9) }); } };
  me.gifts = function (n) { for (var i = 0; i < n; i++) P.push({ k: 2, x: rnd(VW * .05, VW * .95), y: rnd(-VH * .8, -40), vx: rnd(-20, 20), vy: rnd(120, 260), g: 330, f: 0, l: 4, t: 0, s: rnd(20, 42) * U, c: pick(['#E3000F', '#fff', '#FFD56B', '#A80010']), r: rnd(-.5, .5), vr: rnd(-2, 2) }); };
  me.dust = function (x, y, n, col) { for (var i = 0; i < n; i++) { var a = rnd(0, 6.283), v = rnd(30, 190); P.push({ k: 4, x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: 130, f: 2.2, l: rnd(.4, .9), t: 0, s: rnd(2, 5), c: col || '#fff' }); } };
  me.ball = function (x0, y0, x1, y1) { // snowball at the screen
    var b = { k: 5, x: x0, y: y0, x0: x0, y0: y0, x1: x1, y1: y1, vx: 0, vy: 0, g: 0, f: 0, l: 2.6, t: 0, s: 1, blobs: [] }; for (var i = 0; i < 26; i++) { var a = rnd(0, 6.283), d = Math.pow(Math.random(), .7); b.blobs.push([Math.cos(a) * d, Math.sin(a) * d * .9, rnd(.16, .42) * (1.25 - d * .6), Math.random() < .35 ? rnd(.3, 1.2) : 0]); } P.push(b);
  };
  me.run = function (kind, y, h, dir, ms) { P.push({ k: 6, im: kind, x: 0, y: y, h: h, dir: dir || 1, vx: 0, vy: 0, g: 0, f: 0, l: ms / 1000, t: 0 }); };
  me.word = function (text, x, y, size, col, side) { P.push({ k: 7, x: x, y: y, vx: side || rnd(20, 90), vy: rnd(-150, -90), g: 40, f: .6, l: 1.5, t: 0, s: size, c: col || '#E3000F', w: text, r: rnd(-.25, .25), vr: rnd(-.15, .15) }); };
  me.busy = function () { return P.length; };
  function gift(p) {
    var s = p.s; c.fillStyle = p.c; c.fillRect(-s / 2, -s / 2, s, s); var rib = p.c === '#fff' || p.c === '#FFD56B' ? '#E3000F' : '#fff'; c.fillStyle = rib; c.fillRect(-s * .09, -s / 2, s * .18, s); c.fillRect(-s / 2, -s * .09, s, s * .18);
    c.beginPath(); c.ellipse(-s * .15, -s * .58, s * .17, s * .1, .5, 0, 7); c.ellipse(s * .15, -s * .58, s * .17, s * .1, -.5, 0, 7); c.fill();
  }
  /* in the game the snow falls behind the cards, so that no number looks broken */
  var wall = [], wallT = -9; function walls(t) { if (t - wallT > .2 || t < wallT) { wallT = t; wall = ['#panel:not(.out)', '#truck', '#talk'].map(function (s) { var e = $(s); return e && e.getBoundingClientRect(); }).filter(Boolean); } return wall; }
  me.draw = function (t, dt) {
    if (!cv) return; c.setTransform(D, 0, 0, D, 0, 0); c.clearRect(0, 0, VW, VH); var i, p, scr = document.body.getAttribute('data-screen'), W = scr === 'game' ? walls(t) : null, B = W ? null : me.behind; // the snow falls behind the red part of a card: there is text to read
    for (i = 0; i < snow.length; i++) { p = snow[i]; p.y += p.v * dt * (1 + me.storm * 5); p.x += (Math.sin(t * .8 + p.p) * 12 + me.wind) * dt; if (p.y > VH + 8 || p.x > VW + 40) { snow[i] = flake(); continue; } var q = 1, j; if (W) { for (j = 0; j < W.length; j++) if (p.x > W[j].left - 3 && p.x < W[j].right + 3 && p.y > W[j].top - 3 && p.y < W[j].bottom + 3) q = 0; } if (B && p.x > B[0] - 3 && p.y > B[1] - 3 && p.y < B[3] + 3) q = scr === 'finish' || Intro.wrapped() ? (p.x > B[4] + 3 ? 1 : 0) : PHONE ? (p.x > B[4] ? 1 : clamp((B[5] - p.y) / (90 * U), 0, 1)) : clamp((p.x - B[2]) / (90 * U), 0, 1); if (q && !W && me.free) for (j = 0; j < me.free.length; j++) if (p.x > me.free[j].left - 4 && p.x < me.free[j].right + 4 && p.y > me.free[j].top - 4 && p.y < me.free[j].bottom + 4) q = 0; if (!q) continue; c.globalAlpha = p.a * q; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fillStyle = '#fff'; c.fill(); }
    if (me.storm > .02 && !CALM) storm(t);
    for (i = P.length - 1; i >= 0; i--) {
      p = P[i]; p.t += dt; var k = p.t / p.l; if (k >= 1 || (p.k === 2 && p.y > VH + 60)) { P.splice(i, 1); continue; }
      p.px = p.x; p.py = p.y; p.vy += p.g * dt; var fr = Math.exp(-p.f * dt); p.vx *= fr; p.vy *= fr; p.x += p.vx * dt; p.y += p.vy * dt; if (p.vr) p.r += p.vr * dt;
      if (p.k === 0) { c.globalAlpha = clamp((1 - k) * 1.6, 0, 1); c.strokeStyle = p.c; c.lineWidth = p.s; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x - p.vx * .045, p.y - p.vy * .045); c.lineTo(p.x, p.y); c.stroke(); }
      else if (p.k === 1) { c.globalAlpha = clamp((1 - k) * 3, 0, 1); c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.c; c.fillRect(-p.s / 2, -p.s * .3 * Math.abs(Math.cos(p.r * 1.7)), p.s, p.s * .6 * Math.abs(Math.cos(p.r * 1.7)) + 1); c.restore(); }
      else if (p.k === 2) { c.globalAlpha = 1; c.save(); c.translate(p.x, p.y); c.rotate(p.r); gift(p); c.restore(); }
      else if (p.k === 3) { var g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.s); g.addColorStop(0, '#fff'); g.addColorStop(.3, p.c); g.addColorStop(1, 'rgba(255,255,255,0)'); c.globalAlpha = (1 - k) * .5; c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.s, 0, 7); c.fill(); }
      else if (p.k === 4) { c.globalAlpha = 1 - k; c.beginPath(); c.arc(p.x, p.y, p.s, 0, 7); c.fillStyle = p.c; c.fill(); }
      else if (p.k === 5) ball(p);
      else if (p.k === 6) runner(p, k, t);
      else if (p.k === 7) { var z = ease.back(clamp(p.t / .28, 0, 1)); c.globalAlpha = clamp((1 - k) * 2.4, 0, 1); c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.scale(z, z); c.font = p.s + 'px "Kaushan Script",cursive'; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = p.s * .16; c.strokeStyle = '#fff'; c.strokeText(p.w, 0, 0); c.fillStyle = p.c; c.fillText(p.w, 0, 0); c.restore(); }
    }
    c.globalAlpha = 1;
  };
  /* a short snowstorm: long flakes in the wind */
  function storm(t) {
    var n = LITE ? 50 : 170, w = VW + 120, h = VH + 120; c.strokeStyle = '#fff'; c.lineCap = 'round';
    for (var i = 0; i < n; i++) { var a = i * .618034 % 1, b = i * .754878 % 1, v = 620 + 700 * (i * .37 % 1), z = 1 + 4.5 * (i * .29 % 1), x = (a * w + t * v) % w - 60, y = (b * h + t * v * .42) % h - 60; c.globalAlpha = me.storm * (.45 + .5 * b); c.lineWidth = z; c.beginPath(); c.moveTo(x, y); c.lineTo(x - v * .022, y - v * .0092); c.stroke(); }
  }
  function ball(p) {
    var f = clamp(p.t / .42, 0, 1), R = Math.min(VW, VH) * .19;
    if (f < 1) { var x = lerp(p.x0, p.x1, f), y = lerp(p.y0, p.y1, f) - Math.sin(f * Math.PI) * 90, r = lerp(9, R * .52, f * f); c.globalAlpha = 1; c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(150,120,135,.35)'; c.stroke(); return; }
    if (!p.hit) { p.hit = 1; me.dust(p.x1, p.y1, 40); Snd.play('splat'); }
    var s = clamp((p.t - .42) / .1, 0, 1), slide = Math.pow(Math.max(0, p.t - .9), 2) * 60, a = clamp((p.l - p.t) / .7, 0, 1); c.globalAlpha = a; c.save(); c.shadowColor = 'rgba(120,80,95,.35)'; c.shadowBlur = 14; c.fillStyle = '#fff'; c.beginPath();
    p.blobs.forEach(function (b) { var bx = p.x1 + b[0] * R * lerp(.5, 1, ease.out(s)), by = p.y1 + b[1] * R * lerp(.5, 1, ease.out(s)) + slide * (1 + b[3]), br = b[2] * R; c.moveTo(bx + br, by); c.arc(bx, by, br, 0, 7); if (b[3]) { c.moveTo(bx + br * .4, by); c.ellipse(bx, by + slide * b[3] * .6, br * .4, br + slide * b[3] * .7, 0, 0, 7); } }); c.fill(); c.restore();
  }
  function runner(p, k, t) {
    var im = pics[p.im]; if (!im || !im.complete) return; var h = p.h, w = h * im.naturalWidth / im.naturalHeight, n = p.im === 'deer' ? 3 : 1, L = VW + w * (n + 1.4), x = p.dir > 0 ? -w * n * .8 + L * k : VW + w * n * .8 - L * k, i; c.globalAlpha = 1;
    if (p.im === 'sleigh') { var y = p.y + Math.sin(k * 7) * 26 - k * 60; if (Math.random() < .9) P.unshift({ k: 4, x: x - p.dir * w * .45, y: y + h * .2, vx: -p.dir * rnd(20, 90), vy: rnd(-10, 50), g: 40, f: 1, l: rnd(.7, 1.5), t: 0, s: rnd(1.5, 4), c: pick(['#FFD56B', '#fff', '#FFE9A8']) }); c.save(); c.translate(x, y); c.scale(p.dir, 1); c.rotate(-.07 + Math.sin(t * 5) * .025); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore(); return; }
    for (i = n - 1; i >= 0; i--) { var g = Math.sin(t * 13 + i * 2.1); c.save(); c.translate(x - p.dir * i * w * .78, p.y - Math.abs(g) * h * .13); c.scale(p.dir, 1); c.rotate(g * .09); c.drawImage(im, -w / 2, -h, w, h); c.restore(); if (Math.random() < .25) me.dust(x - p.dir * i * w * .78, p.y, 1); }
  }
  return me;
})();

/* Santa: four photo views used like a paper puppet. He breathes, blinks, follows the mouse, talks and reacts to clicks */
var Santa = (function () {
  var el, fig, view = 'front', bub, vis, hid, sr, typing = 0, words = [], shown = 0, said = '', clicks = 0, bag = [], busy = 0, glasses, blinkAt = 2, closed = 0, me = {}, lookAt = 0, auto = 'front', autoAt = 0, talk = 0, spin = 0, hold = 0;
  /* springs: x = value, t = target, v = speed */
  function Sp(k, c, x) { return { x: x || 0, t: x || 0, v: 0, k: k, c: c }; }
  var s = { lean: Sp(120, 11), head: Sp(150, 13), sq: Sp(260, 12), up: Sp(170, 13), x: Sp(120, 14) };
  function step(a, dt) { a.v += ((a.t - a.x) * a.k - a.v * a.c) * dt; a.x += a.v * dt; }
  me.init = function () {
    el = $('#santa'); fig = $('.fig', el); bub = $('.bubble', el); vis = $('.vis', bub); hid = $('.hid', bub); sr = $('.sr', bub); glasses = $('.cool', fig);
    fig.addEventListener('click', function () { me.click(); }); fig.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') me.hi(); });
    window.addEventListener('pointermove', function (e) { var b = fig.getBoundingClientRect(), dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height * .2); lookAt = clamp(dy / VH * 5, -2.5, 3); if (!spin && performance.now() > autoAt) set(Math.abs(dx) < b.width * .75 ? 'front' : dx > 0 ? auto === 'front' && dx < VW * .35 ? 'front' : 'q34' : 'front'); }, { passive: true });
    Clock.on(tick);
  };
  function set(v) { if (v === view) return; view = v; el.setAttribute('data-view', v); s.sq.v -= .5; }
  me.look = function (v, ms) { auto = v; set(v); autoAt = performance.now() + (ms || 1500); };
  function tick(t, dt) {
    if (!el || el.hidden) return; var i, n = Math.max(1, Math.ceil(dt / .012)); for (var k in s) for (i = 0; i < n; i++) step(s[k], dt / n);
    var br = CALM ? 0 : Math.sin(t * 1.7) * .006, sway = CALM ? 0 : Math.sin(t * .7) * .45, nod = CALM ? 0 : Math.sin(t * 1.1 + 1) * .7 + (talk > 0 ? Math.sin(t * 19) * 1.1 : 0); if (talk > 0) talk -= dt;
    fig.style.transform = 'translate(' + s.x.x.toFixed(2) + '%,' + (-s.up.x).toFixed(2) + '%) rotate(' + (s.lean.x + sway).toFixed(3) + 'deg) scale(' + (1 - s.sq.x * .5 - br * .5).toFixed(4) + ',' + (1 + s.sq.x + br).toFixed(4) + ')';
    var h = clamp(s.head.x + nod + lookAt * .5, view === 'q34' ? -4 : -6, view === 'q34' ? 1.8 : 6); fig.style.setProperty('--head', h.toFixed(2) + 'deg');
    if (t > blinkAt) { closed = t + .13; blinkAt = t + (Math.random() < .2 ? .3 : rnd(2.2, 5.5)); } fig.classList.toggle('shut', t < closed);
    if (shown < words.length) { typing += dt * 46; while (typing >= 1 && shown < words.length) { typing--; shown++; } talk = .12; vis.textContent = words.slice(0, shown); hid.textContent = words.slice(shown); }
  }
  me.say = function (text) { if (!text || text === said) return; said = text; words = text; shown = CALM ? text.length : 0; typing = 0; vis.textContent = shown ? text : ''; hid.textContent = shown ? '' : text; sr.textContent = text; bub.classList.remove('pop'); void bub.offsetWidth; bub.classList.add('on', 'pop'); s.head.v += rnd(-14, 14); Snd.speak(text); };
  /* the mouse touches him: a small sign of life, never in the way of the game */
  var hiT = 0, hiN = 0; me.hi = function () {
    var n = performance.now(); if (n < busy || n - hiT < 1500) return; hiT = n; var k = hiN++ % 4; me.look('front', 1500);
    if (k === 0) { s.up.v += 24; s.sq.v += .8; Snd.play('boing'); } else if (k === 1) { me.nod(); Snd.play('jing'); } else if (k === 2) { s.lean.v += 70; s.head.v -= 50; Snd.play('tap'); } else { fig.classList.add('cool-on'); Snd.play('ok'); setTimeout(function () { fig.classList.remove('cool-on'); }, 1500); }
    if (me.free() && Math.random() < .5) Snd.speak('hm');
  };
  me.quiet = function () { bub.classList.remove('on'); said = ''; words = ''; shown = 0; };
  me.jump = function () { s.up.v += 42; s.sq.v += .9; Snd.play('boing'); setTimeout(function () { Snd.play('land'); }, 520); };
  me.nod = function () { s.head.v += 46; };
  me.no = function () { s.head.v -= 40; setTimeout(function () { s.head.v += 70; }, 130); setTimeout(function () { s.head.v -= 60; }, 270); };
  function hand() { var b = fig.getBoundingClientRect(); return [b.left + b.width * .82, b.top + b.height * .8]; }
  function top() { var b = fig.getBoundingClientRect(); return [b.left + b.width * .5, b.top + b.height * .16]; }
  me.hand = hand;
  me.spin = function (times) { var seq = ['front', 'q34', 'side', 'back', 'sideL', 'q34L'], i = 0, n = seq.length * (times || 2); spin = 1; Snd.play('spin'); (function f() { if (i >= n) { spin = 0; set('front'); s.lean.v += 40; return; } view = seq[i % 6]; el.setAttribute('data-view', view); i++; setTimeout(f, 62 + Math.max(0, i - n + 5) * 22); })(); };
  var R = {
    ho: function () { [0, 230, 460].forEach(function (d, i) { setTimeout(function () { s.sq.v += i % 2 ? .75 : -.75; s.head.v += i % 2 ? 40 : -40; var p = top(), z = PHONE ? .62 : 1; Fx.word('Ho!', p[0] + (95 + i * 112) * U * z, p[1] + (36 - i * 26) * U * z, (56 + i * 15) * U * z, 0, 30); }, d); }); me.say(pick(['Ho ho ho! That tickles!', 'Ho ho ho! Hello there!'])); },
    spin: function () { me.spin(2); me.say('I can still do it! Not bad for my age.'); },
    ball: function () { s.lean.v -= 60; me.say('Catch!'); setTimeout(function () { s.lean.v += 130; Snd.play('whoosh'); var h = hand(); Fx.ball(h[0], h[1], VW * rnd(.42, .62), VH * rnd(.36, .5)); }, 260); setTimeout(function () { me.say('Sorry! The window needed cleaning.'); }, 1500); },
    gifts: function () { me.jump(); Fx.gifts(LITE ? 14 : 30); Snd.play('bells'); Snd.play('thuds'); me.say('Oops! Somebody left the doors open!'); },
    deer: function () { me.look('q34', 2500); Fx.run('deer', VH - 4, VH * (PHONE ? .17 : .27), 1, 3600); Snd.play('hoof'); me.say('Hey! Come back! We have work to do!'); },
    sleigh: function () { me.look('q34', 3500); Fx.run('sleigh', VH * (PHONE ? .4 : .3), VH * (PHONE ? .12 : .2), 1, 5200); Snd.play('ride'); me.say('That is my other company car.'); },
    cool: function () { fig.classList.add('cool-on'); me.look('front', 5200); Snd.play('ok'); me.say('Now I look like a real driver.'); setTimeout(function () { fig.classList.remove('cool-on'); }, 5000); },
    fire: function () { me.jump(); Fx.show(6, [VW * .3, VH * .12, VW * .85, VH * .5]); me.say(XMAS ? 'Happy New Year! A little early.' : 'Happy New Year!'); },
    honk: function () { me.nod(); Snd.play('honk'); if (Scene.S.at && Scene.S.truck > .5) { Fx.word('Honk!', Scene.S.at[0], Scene.S.at[1] - 40 * U, 44 * U, '#212429'); Tween.run(420, function (k) { Scene.S.hop = Math.sin(k * Math.PI) * 26 * U; }, ease.soft); } me.say('Honk honk! I love this button.'); },
    storm: function () { me.jump(); Snd.play('wind'); me.say('No problem! We have winter tyres.'); document.body.classList.add('blizzard'); setTimeout(function () { document.body.classList.remove('blizzard'); }, 2900); Tween.run(3600, function (k) { Fx.storm = Math.sin(k * Math.PI); Fx.wind = Fx.storm * 260; }, ease.soft); }
  };
  /* after a click the show belongs to him: tips wait */
  me.free = function () { return performance.now() > hold; };
  me.clicks = function () { return clicks; };
  me.click = function () {
    var now = performance.now(); if (now < busy) { s.sq.v += .4; return; } busy = now + 900; hold = now + 4600; clicks++; set('front'); autoAt = now + 1600; fig.classList.add('known'); Snd.play('tap');
    if (clicks % 10 === 0 && window.Game && Game.bonus()) return;
    if (clicks === 1) { R.ho(); return; } if (!bag.length) { bag = ['ball', 'spin', 'gifts', 'cool', 'deer', 'fire', 'storm', 'sleigh', 'ho']; if (Scene.S.truck > .5) bag.push('honk'); bag.sort(function () { return Math.random() - .5; }); }
    R[bag.pop()]();
  };
  me.react = function (n) { hold = performance.now() + 4600; R[n](); };
  me.springs = s; return me;
})();

/* After the code: the truck unfolds a big screen and the film starts */
var Cinema = (function () {
  var C = window.GAME_CONFIG, me = { seen: false }, el, big, v, open = false, failed = false, asked = false, have = false, T = [], leader, on = false, late = 0, way = 0, text = '', parts = [], why = '';
  function later(f, ms) { T.push(setTimeout(f, ms)); }
  me.has = function () { return !!(C.film && C.film.length); };
  me.isOpen = function () { return open; };
  me.ready = function (n) { return failed || (C.film === 'inside' ? have : v.readyState > 2 || n > 12); };
  /* called inside a click, so that the browser allows the sound later */
  me.prepare = function () {
    if (asked || !me.has()) return; asked = true; v.preload = 'auto'; if (C.film === 'inside') { inside(); return; }
    var L = [].concat(C.film); L.forEach(function (u, i) { var s = document.createElement('source'); s.type = 'video/mp4'; s.src = u; if (i === L.length - 1) s.addEventListener('error', function () { why = 'address'; lost(); }); v.appendChild(s); }); have = true; v.load();
  };
  function inside() { // the film is text at the end of this page: unpack it in small steps, so that nothing stops
    if (!$('#filmEnd')) { if (document.readyState === 'complete') { why = 'cut'; lost(); } else setTimeout(inside, 300); return; }
    text = $('#filmData').textContent.trim(); var i = 0, n = 1 << 20; if (!text) { why = 'empty'; lost(); return; }
    (function part() { if (i < text.length) { parts.push(bytes(text.substr(i, n))); i += n; setTimeout(part, 0); } else next(); })();
  }
  /* three ways to show it: 1 = a normal video, 2 = the same with another kind of address, 3 = our own player that draws it (reel.js). The first one that works stays.
     Windows inside other programs often block 1, 2 or both */
  function next() {
    way++; if (way < 3) { v.src = way === 1 ? URL.createObjectURL(new Blob(parts, { type: 'video/mp4' })) : 'data:video/mp4;base64,' + text; }
    else if (way === 3) { var n = 0, all, c; parts.forEach(function (p) { n += p.length; }); all = new Uint8Array(n); n = 0; parts.forEach(function (p) { all.set(p, n); n += p.length; }); parts = []; text = ''; c = Reel(all, REEL.film); c.id = 'movie'; c.muted = !Snd.on; v.parentNode.replaceChild(c, v); v = c; listen(); }
    else { lost(); return; }
    have = true; v.load(); if (on && open) roll();
  }
  function stuck() { why += way + ':' + (v.why || v.error && v.error.code || 'silent') + ' '; if (C.film === 'inside') next(); else lost(); }
  /* no way worked: the button on the truck becomes a link to the film in the browser */
  function lost() {
    if (failed) return; failed = true; clearTimeout(late); var b = $('#watch'), a; if (C.filmLink) { a = document.createElement('a'); a.id = 'watch'; a.className = b.className; a.href = C.filmLink; a.target = '_blank'; a.rel = 'noopener'; a.innerHTML = b.innerHTML; a.hidden = b.hidden; b.parentNode.replaceChild(a, b); } if (open) trouble();
  }
  function trailer() { // the side of the trailer on the screen
    var t = $('#rest img'), b = t.getBoundingClientRect(); if (b.width < 20 || b.bottom < 40 || b.top > VH - 10) return { x: VW * .3, y: VH - 70 * U, w: VW * .4 }; return { x: b.left + b.width * .012, y: b.top + b.height * .03, w: b.width * .784 };
  }
  function size() { var h = VH - (PHONE ? 200 : 128) * U, w = Math.min(VW - (PHONE ? 20 : 90 * U), h * 16 / 9); return { w: w, h: w * 9 / 16, x: (VW - w) / 2, y: PHONE ? (VH - w * 9 / 16) * .42 : Math.max(18 * U, (VH - 86 * U - w * 9 / 16) / 2) }; }
  function place() { var s = size(); big.style.left = s.x + 'px'; big.style.top = s.y + 'px'; big.style.width = s.w + 'px'; big.style.height = s.h + 'px'; return s; }
  me.resize = function () { if (open) place(); };
  function small(s, fold) { var t = trailer(), k = t.w / s.w; return 'translate(' + (t.x - s.x).toFixed(1) + 'px,' + (t.y - s.h * k - 6 * U - s.y).toFixed(1) + 'px) scale(' + k.toFixed(4) + ')' + (fold ? ' translateY(' + s.h + 'px) scaleY(.004)' : ''); }
  me.play = function () {
    if (open || !me.has()) return; me.prepare(); me.seen = true; if (failed) { trouble(); return; } open = true; on = false; T.forEach(clearTimeout); T = []; el.hidden = false; document.body.classList.add('cinema'); $('.mine b', el).textContent = Ui.player() ? Ui.player().code : ''; $('.cbar', el).classList.remove('in'); $('.bigplay', el).hidden = true; leader.className = 'leader'; $('.prog b', el).style.width = 0; mute(!Snd.on);
    var s = place(), z = big.style; z.transition = 'none'; z.transform = small(s, true); void big.offsetWidth; el.classList.remove('deep'); el.classList.add('dark'); Snd.play('toot'); var R = $('#rest'); R.classList.remove('hop'); void R.offsetWidth; R.classList.add('hop');
    later(function () { Snd.play('door'); z.transition = 'transform .55s cubic-bezier(.3,1.25,.5,1)'; z.transform = small(s, false); }, CALM ? 0 : 420);
    later(function () { Snd.play('whoosh'); z.transition = 'transform .8s cubic-bezier(.7,0,.2,1)'; z.transform = 'none'; el.classList.add('deep'); $('.cbar', el).classList.add('in'); }, CALM ? 50 : 1150);
    /* 3, 2, 1: the needle turns once for every number */
    [3, 2, 1].forEach(function (n, i) { later(function () { leader.classList.remove('run'); void leader.offsetWidth; leader.classList.add('run'); $('b', leader).textContent = n; Snd.play('count'); }, (CALM ? 100 : 1850) + i * 620); });
    later(function () { Snd.play('count', 1); on = true; roll(); }, (CALM ? 100 : 1850) + 3 * 620);
  };
  function roll() {
    if (!open) return; if (failed) { trouble(); return; } leader.className = 'leader wait'; $('b', leader).textContent = ''; clearTimeout(late);
    if (!have) { late = setTimeout(function () { if (open && !have) { why = 'slow'; lost(); } }, 30000); return; } // still being unpacked
    var p = v.play(), t0 = v.currentTime; if (p && p.catch) p.catch(function (e) { if (open && e && e.name === 'NotAllowedError') { clearTimeout(late); leader.className = 'leader off'; $('.bigplay', el).hidden = false; } });
    late = setTimeout(function () { if (open && on && !document.hidden && !v.paused && v.currentTime <= t0 + .05) stuck(); }, C.film !== 'inside' ? 20000 : way === 3 ? 8000 : 4500); // it stands still without any message: try the next way
  }
  function trouble() { // the code is more important, so the screen goes away without a fuss
    if (open) me.close(); var b = $('#watch'); b.hidden = !C.filmLink; if (!C.filmLink) { Ui.toast('The film is not available now.'); return; }
    Ui.toast('The film cannot start here (' + why.trim() + '). Press WATCH OUR FILM to open it.', 9000); $('span', b).textContent = 'WATCH OUR FILM'; b.setAttribute('data-why', why.trim()); b.classList.remove('call'); void b.offsetWidth; b.classList.add('call');
  }
  me.close = function () {
    if (!open || el.classList.contains('bye')) return; T.forEach(clearTimeout); T = []; clearTimeout(late); on = false; v.pause(); if (document.fullscreenElement) document.exitFullscreen(); el.classList.add('bye'); el.classList.remove('deep'); $('.cbar', el).classList.remove('in'); var s = place(), z = big.style; z.transition = 'transform .6s cubic-bezier(.7,0,.3,1)'; z.transform = small(s, false); Snd.play('whoosh');
    setTimeout(function () { z.transition = 'transform .35s cubic-bezier(.6,0,.9,.4)'; z.transform = small(s, true); el.classList.remove('dark'); }, CALM ? 0 : 600);
    setTimeout(function () { el.hidden = true; el.classList.remove('bye'); open = false; document.body.classList.remove('cinema'); $('#watch').hidden = failed && !C.filmLink; if (!failed) $('#watch span').textContent = 'WATCH AGAIN'; Snd.free(); if (window.Ui) Ui.act(); }, CALM ? 50 : 980);
  };
  function mute(m) { v.muted = m; $('#cmute').innerHTML = icon(m ? 'volume-x' : 'volume-2'); $('#cmute').setAttribute('aria-label', m ? 'Sound on' : 'Sound off'); }
  function go() { var p = v.play(); if (p && p.catch) p.catch(function () { /* stopped again at once */ }); }
  function toggle() { if (!on) return; if (v.paused) go(); else v.pause(); }
  function listen() { // the same for the video and for our own player
    v.addEventListener('playing', function () { leader.className = 'leader off'; $('.bigplay', el).hidden = true; }); v.addEventListener('waiting', function () { if (on && open) leader.className = 'leader wait'; });
    v.addEventListener('pause', function () { if (open && !v.ended && !el.classList.contains('bye')) $('.bigplay', el).hidden = false; });
    v.addEventListener('timeupdate', function () { if (v.duration) $('.prog b', el).style.width = v.currentTime / v.duration * 100 + '%'; });
    v.addEventListener('ended', function () { setTimeout(me.close, 700); }); v.addEventListener('click', toggle); if (C.film === 'inside') v.addEventListener('error', function () { if (have) stuck(); });
  }
  me.init = function () {
    el = $('#cinema'); big = $('.big', el); v = $('#movie'); leader = $('.leader', el); listen(); $('.bigplay', el).addEventListener('click', function () { this.hidden = true; roll(); });
    $('.prog', el).addEventListener('click', function (e) { var b = this.getBoundingClientRect(); if (v.duration) { v.currentTime = clamp((e.clientX - b.left) / b.width, 0, 1) * v.duration; if (v.paused) go(); } });
    $('#cclose').addEventListener('click', me.close); $('#ccopy').addEventListener('click', function () { Ui.copyCode(); }); $('#cmute').addEventListener('click', function () { mute(!v.muted); }); $('#watch').addEventListener('click', function () { if (v.currentTime) v.currentTime = 0; me.play(); });
    document.addEventListener('keydown', function (e) { if (!open) return; if (e.key === 'Escape') { e.preventDefault(); me.close(); } else if (e.key === ' ' && document.activeElement === document.body) { e.preventDefault(); toggle(); } });
  };
  return me;
})();
window.Cinema = Cinema;

/* Contact, codes, form, table, pop-ups, QR code */
var Ui = (function () {
  var C = window.GAME_CONFIG, me = {}, player = null, filmT = 0, actT = 0, actN = 0, tipT = 0, tipSeen = false, asked = 0, lastAsk = 0, armed = false, toastT;
  me.toast = function (t, ms) { var e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { e.classList.remove('on'); }, ms || 2600); };
  me.copyText = function (t, ok) {
    var old = function () { var a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); } catch (e) { /* shown on the screen anyway */ } a.remove(); };
    var done = function () { me.toast(ok); Snd.play('ok'); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, function () { old(); done(); }); else { old(); done(); }
  };
  /* ---------- code of the player: one email = one code. The table script counts it the same way ---------- */
  me.codeFor = function (mail) {
    var A = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', s = String(mail).trim().toLowerCase() + '|speedixa-xmas-2026', a = 2166136261, b = 5381, i, o = '';
    for (i = 0; i < s.length; i++) { var k = s.charCodeAt(i); a = Math.imul(a ^ k, 16777619); b = Math.imul(b, 33) ^ k; }
    a ^= a >>> 15; a = Math.imul(a, 2246822507); a ^= a >>> 13; b ^= b >>> 16; b = Math.imul(b, 3266489909); b ^= b >>> 15; a >>>= 0; b >>>= 0;
    for (i = 0; i < 6; i++) { var n = i < 3 ? (a >>> (i * 5 + 3)) : (b >>> ((i - 3) * 5 + 2)); o += A.charAt(n & 31); }
    return C.codePrefix + '-' + o;
  };
  me.player = function () { return player; };
  /* ---------- contact ---------- */
  function contact() {
    var code = player ? player.code : '', sub = code ? 'Speedixa 5% code ' + code : 'Transport request', txt = 'Hello ' + C.name + ',\n\n' + (code ? 'I filled the truck with Santa. My 5% code is ' + code + '.\n' : 'I am playing your holiday game.\n') + 'I need a transport:\nFrom:\nTo:\nLoad:\nDate:\n';
    var H = { mail: 'mailto:' + C.email + '?subject=' + encodeURIComponent(sub) + '&body=' + encodeURIComponent(txt), wa: 'https://wa.me/' + C.whatsapp + '?text=' + encodeURIComponent('Hello ' + C.name + '! ' + (code ? 'My Speedixa code is ' + code + '. ' : '') + 'I need a transport.'), tel: 'tel:' + C.phone.replace(/\s/g, '') }, L = { mail: C.email, wa: C.phone, tel: C.phone };
    $$('[data-by]').forEach(function (a) { var k = a.getAttribute('data-by'); a.href = H[k]; var t = $('em', a) || $('span', a); t.textContent = L[k]; if (!$('em', a)) a.setAttribute('aria-label', (k === 'mail' ? 'Email ' : k === 'wa' ? 'WhatsApp ' : 'Call ') + L[k]); });
  }
  /* on a computer without a mail or phone program the click still helps: the address is copied too */
  function contactClick(e) { var k = this.getAttribute('data-by'); if (k === 'wa') return; if (!PHONE) me.copyText(k === 'mail' ? C.email : C.phone, (k === 'mail' ? 'Email' : 'Phone number') + ' copied: ' + (k === 'mail' ? C.email : C.phone)); }
  /* ---------- link and QR ---------- */
  me.link = function (beat) { var u = /^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname) ? location.origin + location.pathname : C.gameUrl; return u + (beat ? '?beat=' + beat : ''); };
  function qr(el, text) {
    var q = qrcode(0, 'M'); q.addData(text); q.make(); var n = q.getModuleCount(), d = '', y, x; for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (q.isDark(y, x)) d += 'M' + x + ' ' + y + 'h1v1h-1z';
    el.innerHTML = '<svg viewBox="-2 -2 ' + (n + 4) + ' ' + (n + 4) + '" role="img" aria-label="QR code with the link to the game" shape-rendering="crispEdges"><path fill="#fff" d="M-2-2h' + (n + 4) + 'v' + (n + 4) + 'h-' + (n + 4) + 'z"/><path fill="#212429" d="' + d + '"/></svg>';
  }
  me.share = function () {
    var best = window.Game ? Game.best() : 0, url = me.link(best), text = best ? 'I drove with Santa and guessed the roads with ' + best + '% accuracy. Can you beat me?' : 'Santa drives a SPEEDIXA truck. Can you tell him how far it is?';
    if (PHONE && navigator.share) { navigator.share({ title: 'How far, Santa?', text: text, url: url }).catch(function () { /* closed */ }); return; }
    qr($('#qr2'), url); $('#slink').value = url; $('#stext').textContent = best ? 'Your result is ' + best + '%. Your colleague will see it and try to beat it.' : 'Scan the code with a phone or send the link.'; open('#share');
  };
  function open(id) { var e = $(id); e.hidden = false; Tween.hold = true; var b = $('button.red', e); if (b) b.focus({ preventScroll: true }); }
  function shut(id) { $(id).hidden = true; Tween.hold = false; }
  me.labels = function () { document.body.classList.toggle('tight', PHONE || (VW - Math.min(1180 * U, VW - 30 * U)) / 2 < 176 * U); Cinema.resize(); $('#start .copy span').textContent = PHONE ? 'Share' : 'Copy link'; };
  /* ---------- leaving already? ---------- */
  me.arm = function () { if (armed) return; armed = true; try { history.pushState({ spx: 1 }, ''); } catch (e) { /* not important */ } };
  me.exitAsk = function (why) {
    var now = Date.now(); if (player || !$('#exit').hidden || !$('#share').hidden || asked >= 2 || now - lastAsk < 45000) return false; asked++; lastAsk = now;
    var g = window.Game ? Game.info() : { boxes: 0, screen: 'start' }, left = 10 - g.boxes, t, b = 'KEEP DRIVING';
    if (g.screen === 'start') { t = 'One minute with Santa gives you ' + C.discount.replace(' OFF', '') + ' off your next transport.'; b = 'OK, LET’S DRIVE'; }
    else if (g.screen === 'finish') { t = 'Your truck is full and your code is ready. Only your name and email are missing.'; b = 'GET MY CODE'; }
    else if (!g.boxes) { t = 'Santa is ready and the engine is warm. The first load is only one guess away.'; }
    else t = 'Your truck is already ' + g.boxes * 10 + '% full. Only ' + left + (left === 1 ? ' box' : ' boxes') + ' to go, then the ' + C.discount.replace(' OFF', '') + ' discount is yours.';
    $('#etext').textContent = t; $('#stay span').textContent = b; $('#quick').hidden = !C.quickCode || g.screen === 'finish'; $('#ebar').hidden = g.screen !== 'game'; $('#ebar i').style.width = g.boxes * 10 + '%'; $('#ebar b').textContent = g.boxes + '/10'; open('#exit'); Snd.play('horn'); return true;
  };
  function closeExit() { shut('#exit'); }
  /* ---------- table ---------- */
  function send(row) {
    if (!C.tableUrl) return Promise.reject(new Error('no table')); var ctl = window.AbortController ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, 15000);
    return fetch(C.tableUrl, { method: 'POST', body: JSON.stringify(row), redirect: 'follow', signal: ctl ? ctl.signal : undefined }).then(function (r) { return r.json(); }).then(function (j) { clearTimeout(t); if (!j || !j.ok) throw new Error('table'); return j; });
  }
  function queue(row) { var q = store.get('queue', []); q = q.filter(function (r) { return r.email !== row.email; }); q.push(row); store.set('queue', q.slice(-5)); }
  function flush() { var q = store.get('queue', []); if (!q.length || !C.tableUrl) return; send(q[0]).then(function () { store.set('queue', store.get('queue', []).slice(1)); flush(); }, function () { /* next time */ }); }
  /* ---------- form ---------- */
  function submit(e) {
    e.preventDefault(); var n = $('#fname'), m = $('#fmail'), k = $('#fok'), er = $('#ferr'), name = n.value.trim().replace(/\s+/g, ' '), mail = m.value.trim(), bad = null, msg = '';
    [n, m, k].forEach(function (x) { x.removeAttribute('aria-invalid'); });
    if (name.length < 2) { bad = n; msg = 'Please write your name.'; } else if (!/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(mail)) { bad = m; msg = 'Please check your email.'; } else if (!k.checked) { bad = k; msg = 'Please tick the box, then the code is yours.'; }
    er.textContent = msg; if (bad) { bad.setAttribute('aria-invalid', 'true'); bad.focus(); Snd.play('low'); return; }
    if ($('#fweb').value) return; // robots
    var g = Game.info(), row = { name: name, email: mail.toLowerCase(), consent: true, consentText: $('#consent').textContent, code: me.codeFor(mail), accuracy: g.avg || '', tour: g.tour, how: g.skipped ? 'without playing' : 'played', page: me.link(), time: new Date().toISOString() };
    player = { code: row.code, name: name.split(' ')[0] }; store.set('player', player); $('#send').disabled = true; queue(row);
    if (C.tableUrl) send(row).then(function (j) { store.set('queue', store.get('queue', []).filter(function (r) { return r.email !== row.email; })); if (j.code && j.code !== player.code) { player.code = j.code; store.set('player', player); $('#code').textContent = j.code; contact(); } }, function () { /* stays in the queue and is sent again later */ });
    contact(); Cinema.prepare(); me.showCode(true);
  }
  me.finish = function (o) { // o: title, text
    if (C.film === 'inside') setTimeout(Cinema.prepare, 900); // unpacked while the player types
    var k = $('#finish'); k.classList.remove('got'); meter(o.avg); $('#ftitle').textContent = o.title; $('#flead').textContent = o.text; k.hidden = false; document.body.setAttribute('data-screen', 'finish'); $('#fclose').hidden = !o.close; setTimeout(behind, 700);
    if (player) me.showCode(false); else { $('#who').hidden = false; $('#after').hidden = true; $('#send').disabled = false; $('#coupon').className = 'coupon shut'; $('#code').textContent = C.codePrefix + '-••••••'; $('#copy').hidden = true; if (!PHONE) setTimeout(function () { $('#fname').focus({ preventScroll: true }); }, 700); }
  };
  me.showCode = function (fresh) {
    $('#who').hidden = true; $('#after').hidden = false; $('#finish').classList.add('got'); var s = $('#saved'); s.innerHTML = '<span></span><span></span>'; s.firstChild.textContent = (player.name ? player.name + ', this' : 'This') + ' code is yours.'; s.lastChild.textContent = 'Send it to me with your next request.';
    var cp = $('#coupon'), el = $('#code'), code = player.code; cp.className = 'coupon open' + (fresh ? ' fresh' : ''); $('#copy').hidden = false;
    if (fresh) { $('#ftitle').textContent = 'HERE IS YOUR CODE!'; $('#flead').textContent = ''; Snd.play('win'); var b = cp.getBoundingClientRect(); Fx.confetti(b.left + b.width / 2, b.top + b.height / 2, 120); Fx.show(5, [VW * .1, VH * .06, VW * .9, VH * .4]); roll(el, code); setTimeout(function () { if (Snd.on) Snd.speak(XMAS ? 'Merry Christmas!' : 'Happy New Year!'); }, 1500); } else el.textContent = code;
    $('#watch').hidden = !Cinema.has(); $('#watch span').textContent = Cinema.seen ? 'WATCH AGAIN' : 'WATCH OUR FILM'; soon(fresh ? 3200 : 1900); me.act(); behind(); var W = $('.ways'); W.classList.add('in'); setTimeout(function () { W.classList.remove('in'); }, 1500); if (fresh) count();
    $('.left').scrollTop = 0; $('#finish').scrollTop = 0;
  };
  /* the film starts by itself, once in every visit: as soon as it is ready and nothing is in the way */
  function soon(ms) {
    clearTimeout(filmT); if (!Cinema.has()) return; var n = 0; if (C.film !== 'inside') Cinema.prepare(); // a film with an address loads while the code is shown
    filmT = setTimeout(function go() { if (Cinema.seen || $('#finish').hidden || !$('#finish').classList.contains('got')) return; if (n++ < 240 && (document.hidden || !$('#share').hidden || !$('#exit').hidden || !Cinema.ready(n))) { filmT = setTimeout(go, 500); return; } Cinema.play(); }, ms);
  }
  /* the discount on the coupon counts up */
  function count() { var e = $('#coupon strong'), n = parseInt(C.discount, 10), i = 0; if (CALM || !n || n > 40) return; var id = setInterval(function () { e.textContent = C.discount.replace(/^\d+/, i); if (i++ >= n) clearInterval(id); }, 900 / n); }
  function roll(el, code) { if (CALM) { el.textContent = code; return; } var A = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', i0 = code.indexOf('-') + 1, t = 0, id = setInterval(function () { t++; var n = Math.floor(t / 5), o = code.slice(0, i0 + n); for (var i = o.length; i < code.length; i++) o += pick(A); el.textContent = o; if (n % 1 === 0 && t % 5 === 0) Snd.play('tick'); if (o.slice(0, code.length) === code || n >= code.length - i0) { clearInterval(id); el.textContent = player.code; } }, 45); }
  /* ---------- speedometer beside the title: how good the guesses were ---------- */
  function meter(a) {
    var m = $('#meter'), n = $('.needle', m), b = $('b', m); m.hidden = !a; if (!a) return; n.style.transition = 'none'; n.style.transform = 'rotate(-104deg)'; b.textContent = '0%'; void m.getBoundingClientRect();
    setTimeout(function () { n.style.transition = ''; n.style.transform = 'rotate(' + (-104 + 112 * clamp(a, 0, 100) / 100).toFixed(1) + 'deg)'; var t0 = performance.now(); (function f() { var k = clamp((performance.now() - t0) / 1300, 0, 1); b.textContent = Math.round(a * ease.out(k)) + '%'; if (k < 1) requestAnimationFrame(f); })(); }, 520);
  }
  /* ---------- the contact buttons take turns: letter, WhatsApp, phone ---------- */
  var ACTS = ['mail', 'wa', 'tel'], SAY = { mail: 'Email me!', wa: 'WhatsApp me!', tel: 'Call me!' };
  function title(t) { var e = $('#talkT'); if (e.textContent === t) return; e.classList.remove('flip'); void e.offsetWidth; e.classList.add('flip'); setTimeout(function () { e.textContent = t; }, CALM ? 0 : 150); }
  function light(k) { $$('.act1').forEach(function (a) { a.classList.remove('act1'); }); if (k) $$('#talk [data-by=' + k + '],.ways [data-by=' + k + '],.mini3 [data-by=' + k + ']').forEach(function (a) { void a.offsetWidth; a.classList.add('act1'); }); }
  function turn() { if (document.hidden || $('#talk:hover,.ways:hover') || document.body.classList.contains('cinema')) return; var k = actN++ % 4; if (k === 3) { light(); title('Need a truck?'); $('#talkMore').innerHTML = icon('message-circle'); return; } light(ACTS[k]); title(SAY[ACTS[k]]); $('#talkMore').innerHTML = icon({ mail: 'mail', wa: 'whatsapp', tel: 'phone' }[ACTS[k]]); }
  me.act = function () { clearInterval(actT); actN = 0; actT = setInterval(turn, 2300); };
  me.copyCode = function () { me.copyText(player.code, 'Code copied: ' + player.code); };
  /* ---------- ten seconds after the start: the sound can be switched off ---------- */
  me.soundTip = function () {
    if (tipSeen) return; clearTimeout(tipT); var t0 = performance.now(); (function look() { tipT = setTimeout(function () { if (tipSeen || !Snd.on) return; if (performance.now() - t0 < 10000 || Tween.hold || document.body.classList.contains('showing') || Game.info().screen !== 'game') { if (performance.now() - t0 < 90000) look(); return; } tipSeen = true; var b = $('#sound').getBoundingClientRect(), e = $('#tip'); e.hidden = false; var w = e.offsetWidth, x = clamp(b.left + b.width / 2 - 34 * U, 10, VW - w - 10); e.style.left = x + 'px'; e.style.top = b.bottom + 15 * U + 'px'; e.style.setProperty('--tail', b.left + b.width / 2 - x + 'px'); void e.offsetWidth; e.classList.add('on'); $('#sound').classList.add('call'); tipT = setTimeout(me.tipOff, 7000); }, 250); })();
  };
  me.tipOff = function () { clearTimeout(tipT); tipSeen = true; $('#sound').classList.remove('call'); var e = $('#tip'); e.classList.remove('on'); setTimeout(function () { e.hidden = true; }, 260); };
  me.init = function () {
    player = store.get('player', null); contact(); $$('[data-by]').forEach(function (a) { a.addEventListener('click', contactClick); });
    $('#consent').innerHTML = 'I consent to the processing of my personal data in accordance with the <a target="_blank" rel="noopener"></a> of Speedixa Sp. z o.o.'; var a = $('#consent a'); a.href = C.privacyUrl; a.textContent = 'privacy policy';
    $('#coupon strong').textContent = C.discount; $('#valid').textContent = 'Valid until ' + C.validShort; $('#terms').textContent = 'Valid until ' + C.validLong + '. One use per customer. Cannot be combined with other discounts. The code is personal to you.';
    qr($('#qr1'), me.link()); $$('[data-share]').forEach(function (b) { b.addEventListener('click', function () { if (b.classList.contains('copy') && !PHONE) me.copyText(me.link(), 'Link copied. Send it to a colleague!'); else me.share(); }); });
    $('#who').addEventListener('submit', function (e) { e.preventDefault(); }); $('#send').addEventListener('click', submit); /* also where forms are blocked; Enter in a field presses the button too */ $('#copy').addEventListener('click', me.copyCode); $('#peep').addEventListener('pointerenter', function () { var e = this; e.classList.remove('hop'); void e.offsetWidth; e.classList.add('hop'); Snd.speak('Ho ho ho!'); }); $('#rest img').addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') me.toot(); }); $('#rest img').addEventListener('click', function () { var w = $('#watch'); if (w.hidden || !$('#finish').classList.contains('got')) me.toot(true); else w.click(); }); /* the truck brings the film */
    $('#stay').addEventListener('click', function () { closeExit(); Game.stay(); }); $('#eclose').addEventListener('click', closeExit); $('#quick').addEventListener('click', function () { closeExit(); Game.quick(); });
    $('#sclose').addEventListener('click', function () { shut('#share'); }); $('#scopy').addEventListener('click', function () { me.copyText($('#slink').value, 'Link copied. Send it to a colleague!'); shut('#share'); });
    ['#exit', '#share'].forEach(function (id) { $(id).addEventListener('click', function (e) { if (e.target === this) shut(id); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { shut('#exit'); shut('#share'); } });
    /* the mouse goes to the tabs, the address bar or the X */
    document.addEventListener('mouseout', function (e) { if (!e.relatedTarget && e.clientY <= 2 && performance.now() > 5000) me.exitAsk('mouse'); });
    window.addEventListener('popstate', function () { if (!armed) return; armed = false; if (me.exitAsk('back')) me.arm(); else history.back(); });
    var tab = document.title; document.addEventListener('visibilitychange', function () { document.title = document.hidden && !player ? (window.Game && Game.info().boxes ? 'Your truck is ' + Game.info().boxes * 10 + '% full' : 'Santa is waiting for you') : tab; });
    $('#talk .mini').src = ASSET('truck-r.webp'); $$('#talk a').forEach(function (a) { a.addEventListener('pointerenter', function () { var k = a.getAttribute('data-by'); light(k); title(SAY[k]); }); }); $('#talk').addEventListener('pointerleave', function () { light(); title('Need a truck?'); }); me.act(); $('#tip').addEventListener('click', function () { if (Snd.on) $('#sound').click(); else me.tipOff(); });
    $('#talkMore').addEventListener('click', function () { var o = $('#talk').classList.toggle('open'); this.setAttribute('aria-expanded', o); }); document.addEventListener('pointerdown', function (e) { if (!e.target.closest('#talk')) $('#talk').classList.remove('open'); });
    flush();
  };
  var tootT = 0; me.toot = function (click) { var n = performance.now(), R = $('#rest'); if (n - tootT < (click ? 1200 : 6000)) return; tootT = n; R.classList.remove('hop'); void R.offsetWidth; R.classList.add('hop'); Snd.play('horn'); };
  me.forget = function () { player = null; store.set('player', null); };
  return me;
})();

/* The game itself: five trips, one truck to fill */
var Game = (function () {
  var S = Scene.S, me = {}, C = window.GAME_CONFIG, mode = 'idle', screen = 'start', token = 0, stops = 0, shows = 0, endShow = null, replace = null, lively = 0, tour = 0, leg = 0, boxes = 0, accs = [], guess = 100, touched = 0, lastInput = 0, lastKind = '', tipAt = 0, idleN = 0, skipped = false, bonusDone = false, goDone = null, nextDone = null, drag = false, LEG = {}, beat = 0, names = [], save = null, pend = null;
  var STOP = {};
  function alive(t) { if (t !== token) throw STOP; }
  function legOf(t, i) { var T = TOURS[t], from = i ? T.stops[i - 1][0] : T.start, st = T.stops[i], r = new Road(LEG[from + '>' + st[0]], st[1]); r.hint = st[2]; return r; }

  /* ---------- places on the screen ---------- */
  function free(box) {
    var top = $('#panel').offsetTop, T = $('#truck'), k = clamp(U, .8, 1.25), F = $('#santa');
    if (PHONE) { // over Santa, or beside him
      var y = T.offsetTop + T.offsetHeight + 80 * k, a = [70 * k, y, VW - 68 * k, F.offsetTop - 34 * k], b = [F.offsetWidth + 62 * k, y, VW - 68 * k, top - 166 * k]; if (!box) return a;
      var fit = function (f) { return Math.min((f[2] - f[0]) / (box[2] - box[0]), (f[3] - f[1]) / (box[3] - box[1])); }; return fit(b) > fit(a) * 1.05 ? b : a;
    }
    return [F.offsetLeft + F.offsetWidth + 84 * k, 96 * k, T.offsetLeft - 88 * k, top - 76 * k];
  }
  function camera(r) { return GeoMap.fit(r.box, free(r.box), 2.25); }
  function home() { var s = Math.max(VW / 2250, VH / 1500); return { x: 80, y: 90, s: s }; }
  me.relayout = function () {
    if (screen === 'start' || !S.road) GeoMap.cam = home(); else GeoMap.cam = camera(S.road);
    GeoMap.resize(); Scene.resize(); Fx.resize(); Scene.traffic(); if (replace) replace();
  };

  /* ---------- the truck card ---------- */
  var COLORS = [['#E3000F', '#fff'], ['#fff', '#E3000F'], ['#FFD56B', '#A80010'], ['#A80010', '#FFD56B']];
  function boxHtml(n, name) { var c = COLORS[n % 4]; return '<div class="bx" style="--a:' + c[0] + ';--b:' + c[1] + '">' + icon(CARGO[name][0], 2.4) + '</div>'; }
  function slotAt(i) { return $('#slots').children[i]; }
  function resetTruck() { var h = ''; for (var i = 0; i < 10; i++) h += '<span></span>'; $('#slots').innerHTML = h; $('#count').textContent = '0'; $('#truck').classList.remove('full', 'gone'); }
  function flyBox(from, name) { // one box flies into its place
    if (boxes >= 10) return Promise.resolve(); var i = boxes++; names[i] = name; var sl = slotAt(i), b = document.createElement('div'), r = sl.getBoundingClientRect(); b.className = 'fly'; b.innerHTML = boxHtml(i, name); b.style.width = r.width + 'px'; b.style.height = r.height + 'px'; document.body.appendChild(b);
    var x1 = r.left, y1 = r.top, x0 = from[0] - r.width / 2, y0 = from[1] - r.height / 2, up = Math.min(y0, y1) - 90 * U; Snd.play('whoosh');
    return Tween.run(CALM ? 200 : 760, function (k, t) { var q = 1 - k, x = q * q * x0 + 2 * q * k * (x0 + x1) / 2 + k * k * x1, y = q * q * y0 + 2 * q * k * up + k * k * y1; b.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + lerp(1.7, 1, k) + ') rotate(' + (q * -200) + 'deg)'; }, ease.soft, true).then(function () {
      b.remove(); sl.innerHTML = boxHtml(i, name); sl.className = 'in'; $('#count').textContent = i + 1; var T = $('#truck'); T.classList.remove('bump'); void T.offsetWidth; T.classList.add('bump'); Snd.play('box');
    });
  }
  function ticket(kind, name) {
    var c = CARGO[name], t = $('#ticket'); t.className = 'ticket ' + kind; $('.tic', t).innerHTML = icon(c[0], 2.1); $('small', t).textContent = kind === 'wait' ? 'Waiting in ' + name : 'Loaded in ' + name; $('strong', t).textContent = c[1]; $('em', t).textContent = c[2]; $('p', t).textContent = c[3]; void t.offsetWidth; t.classList.add('pop');
  }

  /* ---------- the guess ---------- */
  function setGuess(v, by) {
    if (mode !== 'guess') return; v = clamp(Math.round(v) || 0, 0, 1200); guess = v; touched++; lastInput = performance.now(); S.guess = v;
    if (by !== 'type') $('#km').value = v; if (by !== 'range') $('#range').value = v; paintRange(); $('#km').style.setProperty('--n', Math.max(3, $('#km').value.length)); $('#ask').classList.add('set'); Snd.play('tick', v);
  }
  function paintRange() { var r = $('#range'); r.style.setProperty('--p', ((clamp(guess, 50, 1200) - 50) / 1150 * 100).toFixed(2) + '%'); }
  function cityNear(km, road) { // a big city that is as far as the guess, in about the same direction
    var o = road.start, a = Math.atan2(road.end[1] - o[1], road.end[0] - o[0]), best = null, bv = 1e9;
    GeoMap.names.cities.forEach(function (n) { if (n[4] < 550000 || n[0] === road.from || n[0] === road.to) return; var dx = n[1] - o[0], dy = n[2] - o[1], d = Math.hypot(dx, dy), e = Math.abs(d - km) / km; if (e > .1) return; var w = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - a), Math.cos(Math.atan2(dy, dx) - a))), v = e * 4 + w * .6; if (v < bv) { bv = v; best = n[0]; } });
    return best;
  }
  function tips(now) { // Santa thinks aloud
    if (mode !== 'guess' || !Santa.free()) return; var r = S.road, c = guess / ROADS / r.air, h = Math.round(guess / 70 * 2) / 2, k, t, city;
    if (touched && now - lastInput > 750 && tipAt < lastInput && !drag) {
      tipAt = now; idleN = 0;
      if (guess < 60) { k = 'tiny'; t = guess + ' km? We are still in ' + r.from + '!'; }
      else if (c < .95) { k = 'short'; t = pick(['More! The circle does not touch ' + r.to + ' yet.', 'A bit more. ' + r.to + ' is still outside the circle.', 'That is too short, my friend.']); }
      else if (c < 1.09) { k = 'air'; t = pick(['The circle is at ' + r.to + '. ', 'Good, we can get there. ']) + r.hint; }
      else if (c < 1.45) { k = 'ok'; t = pick([guess + ' km is about ' + h + ' hours for a truck. GO?', 'Sounds like a real driver. Press GO!', 'I like it. Shall we go?', guess + ' km? My feeling says: GO!']); if (/[2-9]\.5|1\d\.5|1\.5/.test(h) || h === 1) t = t.replace(h + ' hours', h + (h === 1 ? ' hour' : ' hours')); }
      else { city = cityNear(guess, r); k = 'far'; t = city ? guess + ' km? That is as far as ' + city + '!' : 'So far? We only want to go to ' + r.to + '!'; }
      if (k !== lastKind || Math.random() < .5) { lastKind = k; Santa.say(t); if (k === 'far' || k === 'tiny') Santa.no(); else if (k === 'ok') Santa.nod(); Santa.look(k === 'ok' ? 'front' : 'q34', 1200); }
      return;
    }
    if (now - Math.max(lastInput, tipAt) > (idleN ? 9500 : 7000)) {
      tipAt = now; var L = [r.hint, PHONE ? 'Pull the red circle on the map.' : 'You can pull the red circle on the map, or type a number.', 'The circle shows how far we get on a normal road. Straight motorway? A bit less. Mountains? A bit more.', 'A truck drives about 70 km in one hour.', 'Click me if you are bored. I dare you!']; Santa.say(L[idleN % L.length]); Santa.look(idleN % 2 ? 'front' : 'q34', 1500); idleN++;
    }
  }

  function knobAngle(r) { // beside the city, where the window has the most room
    var a = Math.atan2(r.end[1] - r.start[1], r.end[0] - r.start[0]), f = free(r.box), o = GeoMap.pt(r.start[0], r.start[1]), R = r.air * GeoMap.cam.s, best = a, bv = -1e9;
    [-.62, .62, -.95, .95].forEach(function (d) { var x = o[0] + Math.cos(a + d) * R, y = o[1] + Math.sin(a + d) * R, v = Math.min(0, x - f[0] + 40, f[2] + 40 - x, y - f[1] + 30, f[3] + 30 - y) - Math.abs(d) * 14; if (v > bv) { bv = v; best = a + d; } }); return best;
  }

  /* ---------- one trip ---------- */
  function panel(cls) { $('#panel').className = cls; }
  async function trip(t) {
    var r = S.road = legOf(tour, leg), first = leg === 0, enter = first || S.truck < .5; keep(leg); S.km = 0; S.extra = 0; S.lock = 0; S.dest = 0; S.pinHop = 0; S.ring = 0; S.knob = 0; S.flagA = 0; S.deer = 0; S.roadA = first ? 0 : 0; S.hop = 0; mode = 'move'; panel('out'); Fx.day();
    $('#tripNo').textContent = 'Trip ' + (leg + 1); $$('#tripDots i').forEach(function (d, i) { d.className = i < leg ? 'done' : i === leg ? 'now' : ''; }); $('#legFrom').textContent = r.from; $('#legTo').textContent = r.to; ticket('wait', r.to);
    GeoMap.skip = {}; GeoMap.skip[r.from] = GeoMap.skip[r.to] = 1;
    if (enter) S.truck = 0; if (first) Santa.say('Your turn! First we drive to ' + r.to + '.'); else Santa.say(pick(['Next stop: ' + r.to + '!', 'Now to ' + r.to + '!', r.to + ' is waiting for us!']));
    Santa.look('q34', 2500); await GeoMap.go(camera(r), CALM ? 300 : 1250); alive(t); Scene.traffic();
    Tween.run(450, function (k) { S.roadA = k; }); if (enter) { Tween.run(620, function (k) { S.truck = k; }, ease.soft).then(function () { Snd.play('box'); Fx.dust(S.at[0], S.at[1] + 18, 14); }); await wait(260); alive(t); }
    Snd.play('pop'); await Tween.run(420, function (k) { S.dest = k; }, ease.out); alive(t);
    /* your turn */
    S.ang = S.angT = knobAngle(r); S.view = free(r.box); mode = 'guess'; touched = 0; lastKind = ''; guess = S.guess = 100; S.ringKm = 0; $('#km').value = 100; $('#km').style.setProperty('--n', 3); $('#range').value = 100; paintRange(); $('#ask').className = ''; panel('ask'); lastInput = tipAt = performance.now(); idleN = 0;
    if (!PHONE) { $('#km').focus({ preventScroll: true }); $('#km').select(); } Tween.run(500, function (k) { S.ring = S.knob = k; }); setTimeout(function () { if (t === token && mode === 'guess' && !touched && Santa.free()) Santa.say(first ? 'Pull the red circle to ' + r.to + '. ' + r.hint : 'How many km to ' + r.to + '? ' + r.hint); }, first ? 900 : 700);
    var g = await new Promise(function (ok) { goDone = ok; }); alive(t); await drive(t, r, g); alive(t);
  }
  async function drive(t, r, g) {
    var real = r.km, acc = Math.max(0, 1 - Math.abs(g - real) / real), pct = Math.round(acc * 100), near = pct >= 97, reach = near ? real : Math.min(g, real), gain = pct >= 95 ? 3 : pct >= 80 ? 2 : 1, cm = GeoMap.cam.s;
    mode = 'drive'; panel('ask busy'); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); Santa.look('q34', 6000); Santa.say(['Here we go!', 'Hold on tight!', 'Engine on. Radio on!', 'Here we go again!', 'Hold on tight! This is the last one.'][leg]); Tween.run(300, function (k) { S.knob = 1 - k; S.ring = 1 - k * .55; }); if (!leg) Snd.play('toot'); Snd.engine(true); S.move = 1; S.flag = '0 km'; Tween.run(250, function (k) { S.flagA = k; });
    var shown = near ? g : reach; await Tween.run(clamp(1300 + reach * 3, 1700, 3900), function (k) { S.km = reach * k; S.flag = Math.round(shown * k) + ' km'; }, ease.soft, true); alive(t);
    if (!near && g < real) { // no more fuel: the reindeer help
      S.move = 0; Snd.engine(false); Snd.play('low'); Santa.no(); Santa.say((stops++ % 2 ? 'Stop! ' : 'Stop! We are empty! ') + (real - g) + ' km are missing.'); await Tween.run(650, function () { }, ease.io, true); alive(t); Snd.play('bells'); await Tween.run(320, function (k) { S.deer = k; }, ease.soft, true); S.move = 1;
      await Tween.run(clamp(700 + (real - g) * 4, 900, 2300), function (k) { S.km = lerp(reach, real, k); S.flag = '+' + Math.round((real - g) * k) + ' km'; }, ease.soft, true); alive(t); Tween.run(300, function (k) { S.deer = 1 - k; });
    } else if (!near) { // too far: past the city and back
      var px = clamp((g - real) * cm, 40 * U, 150 * U); var q = r.pos(real * .72), l = Math.hypot(r.end[0] - q[0], r.end[1] - q[1]) || 1; S.extraDir = [(r.end[0] - q[0]) / l, (r.end[1] - q[1]) / l]; await Tween.run(clamp(500 + (g - real) * 2, 600, 1300), function (k) { S.extra = px * k; S.flag = Math.round(lerp(real, g, k)) + ' km'; }, ease.out, true); alive(t); Santa.no(); Santa.say('Too far! ' + r.to + ' is behind us!'); S.lock = S.flip; Snd.engine(false); Snd.play('beep');
      await Tween.run(1050, function (k) { S.extra = px * (1 - k); S.flag = '–' + Math.round((g - real) * k) + ' km'; }, ease.io, true); alive(t); S.extra = 0;
    }
    S.move = 0; S.lock = 0; Snd.engine(false); mode = 'result'; accs.push(pct); Tween.run(300, function (k) { S.ring = .45 * (1 - k); S.flagA = 1 - k; });
    /* result */
    $('#real').textContent = real + ' km'; $('#yours').textContent = g + ' km'; var A = $('#acc'); A.textContent = '0%'; Tween.run(600, function (k) { A.textContent = Math.round(pct * k) + '%'; }, ease.out); $('#accText').textContent = '+' + Math.min(gain, 10 - boxes) + (Math.min(gain, 10 - boxes) === 1 ? ' box' : ' boxes');
    panel('answer' + (pct >= 95 ? ' great' : pct >= 80 ? ' good' : '')); $('#next i').style.width = '0';
    var B = GeoMap.pt(r.end[0], r.end[1]); if (pct >= 95) { Snd.play('win'); Fx.show(near ? 6 : 3, [B[0] - 170 * U, B[1] - 260 * U, B[0] + 170 * U, B[1] - 70 * U]); Santa.jump(); } else Snd.play(pct >= 80 ? 'ok' : 'low'); Tween.run(420, function (k) { S.hop = Math.sin(k * Math.PI) * 20 * U; S.pinHop = k * 34 * U; }, ease.soft);
    var off = Math.abs(g - real), way = r.km / r.air, why = g < real && way > 1.3 ? ' This road has more turns.' : g > real && way < 1.21 ? ' This road is almost straight.' : '';
    Santa.look('front', 2600); Santa.say(g === real ? 'Wow! Perfect! Exactly ' + real + ' km!' : near ? pick(['Wow! Perfect! Only ' + off + ' km off.', 'Perfect! You know this road!']) : pct >= 95 ? pick(['Very good! Three boxes for you!', 'Very good! Only ' + off + ' km off.']) : pct >= 80 ? (why ? 'Not bad!' + why + ' Two boxes.' : pick(['Not bad! Two boxes go in.', 'Not bad! ' + off + ' km off. Two boxes.'])) : why ? 'Nobody is perfect!' + why + ' One box.' : 'Nobody is perfect! One box goes in.');
    await Tween.run(420, function () { }, ease.io, true); ticket('load', r.to); for (var i = 0; i < gain && boxes < 10; i++) { var p = flyBox([B[0], B[1] - 30 * U], r.to); if (i < gain - 1 && boxes < 10) await Tween.run(230, function () { }, ease.io, true); else await p; alive(t); }
    S.done.push(r); keep(leg + 1); if (boxes >= 10) return; var last = leg === 4; $('#next span').textContent = last ? 'LOAD THE REST' : 'NEXT TRIP';
    var bar = $('#next i'), over = false; await new Promise(function (ok) { nextDone = ok; Tween.run(CALM ? 9000 : 5200, function (k) { bar.style.width = k * 100 + '%'; }, function (v) { return v; }).then(ok); }); nextDone = null; alive(t); Tween.run(260, function (k) { S.dest = 1 - k; });
  }

  /* ---------- the game shows itself first: three steps, about nine seconds. A click ends it ---------- */
  function show(t) {
    return new Promise(function (ok) {
      var over = false, H = $('#how'), hand = $('.hand', H), cap = $('.cap', H), q = shows++ ? 1.35 : 1, D = tour === 0 ? [3, 1] : [0, 1], r = S.road = legOf(D[0], D[1]), G = Math.round(ROADS * r.air / 5) * 5, pct = Math.round((1 - Math.abs(G - r.km) / r.km) * 100), hx = VW * .6, hy = VH + 80, hs = 1, last;
      function chk() { if (over || t !== token) throw STOP; }
      function T(ms, f, e) { return Tween.run(ms / q, f || function () { }, e || ease.io).then(chk); }
      function put() { hand.style.transform = 'translate(' + hx.toFixed(1) + 'px,' + hy.toFixed(1) + 'px) scale(' + hs.toFixed(3) + ')'; }
      function to(p, ms) { var x = hx, y = hy; return T(ms, function (k) { hx = lerp(x, p[0], k); hy = lerp(y, p[1], k) - Math.sin(k * Math.PI) * 22 * U; put(); }); }
      function press(d) { if (d) { var w = document.createElement('i'); w.className = 'wave'; w.style.left = hx + 'px'; w.style.top = hy + 'px'; H.appendChild(w); setTimeout(function () { w.remove(); }, 700); } return T(120, function (k) { hs = d ? 1 - .17 * k : .83 + .17 * k; put(); }, ease.soft); }
      function knob(v) { var o = GeoMap.pt(r.start[0], r.start[1]), R = v / ROADS * GeoMap.cam.s; return [o[0] + Math.cos(S.ang) * R, o[1] + Math.sin(S.ang) * R]; }
      function set(v) { guess = S.guess = v; $('#km').value = v; $('#km').style.setProperty('--n', 3); $('#range').value = v; paintRange(); Snd.play('tick', v); }
      function area() { var f = free(r.box), m = (PHONE ? 22 : 44) * U; return [f[0] - m * (PHONE ? 2.2 : 1), f[1] - m, f[2] + m * (PHONE ? 2.2 : 1), f[3] + m]; }
      function around(id) { var e = $(id), m = 9 * U; return [e.offsetLeft - m, e.offsetTop - m, e.offsetLeft + e.offsetWidth + m, e.offsetTop + e.offsetHeight + m]; }
      function step(n, where, text, under) { // light on one place, a short text beside it
        last = [n, where, text, under]; var b = where(), h = $('.hole', H), w, x, y; H.classList.add('on'); H.classList.toggle('nohand', n === 3); b = [Math.max(6, b[0]), Math.max(6, b[1]), Math.min(VW - 6, b[2]), Math.min(VH - 6, b[3])];
        h.style.left = b[0] + 'px'; h.style.top = b[1] + 'px'; h.style.width = b[2] - b[0] + 'px'; h.style.height = b[3] - b[1] + 'px'; $('b', cap).textContent = n; $('span', cap).innerHTML = text; w = cap.offsetWidth; x = clamp((b[0] + b[2]) / 2 - w / 2, 10, VW - w - 10); y = under ? b[3] + 14 * U : Math.max(10, b[1] - cap.offsetHeight * (where === area ? .62 : 1) - (where === area ? 0 : 12 * U)); cap.style.left = x + 'px'; cap.style.top = y + 'px'; cap.classList.remove('pop'); void cap.offsetWidth; cap.classList.add('pop');
        $$('.count i', H).forEach(function (d, i) { d.className = i < n ? 'done' : ''; });
      }
      replace = function () { if (last) step.apply(null, last); };
      endShow = function () {
        if (over) return; over = true; endShow = replace = null; Tween.clear(); Snd.engine(false); $$('.fly').forEach(function (e) { e.remove(); }); boxes = 0; names = []; resetTruck(); S.move = S.flagA = S.ring = S.knob = S.held = S.hop = S.pinHop = 0; $('#go').classList.remove('down'); panel('out'); H.className = ''; setTimeout(function () { if (!endShow) H.hidden = true; }, 320); document.body.classList.remove('showing'); ok();
      };
      (async function () {
        mode = 'show'; ['km', 'extra', 'lock', 'dest', 'pinHop', 'ring', 'knob', 'flagA', 'deer', 'hop', 'truck', 'roadA', 'move'].forEach(function (k) { S[k] = 0; }); Fx.day(); document.body.classList.add('showing'); $('#tripNo').textContent = 'How it works'; $('#legFrom').textContent = r.from; $('#legTo').textContent = r.to; ticket('wait', r.to); GeoMap.skip = {}; GeoMap.skip[r.from] = GeoMap.skip[r.to] = 1;
        H.hidden = false; H.className = ''; put(); Santa.look('front', 2800); Santa.say('Ho ho ho! Look, it is easy!');
        await GeoMap.go(camera(r), CALM ? 300 : 1050 / q).then(chk); Scene.traffic(); Tween.run(400, function (k) { S.roadA = k; }); Tween.run(560, function (k) { S.truck = k; }, ease.soft).then(function () { Snd.play('box'); Fx.dust(S.at[0], S.at[1] + 18, 14); });
        await T(260); Snd.play('pop'); await T(300, function (k) { S.dest = k; }, ease.out);
        /* 1: the circle */
        S.held = 1; S.view = free(r.box); S.ang = S.angT = knobAngle(r); set(90); S.ringKm = 90; $('#ask').className = ''; panel('ask'); step(1, area, 'Pull the red circle to the city'); Tween.run(350, function (k) { S.ring = S.knob = k; }); await to(knob(90), 620); await press(1); $('#ask').classList.add('set');
        var a0 = S.ang, a1 = Math.atan2(r.end[1] - r.start[1], r.end[0] - r.start[0]) + .13; while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI; while (a0 - a1 > Math.PI) a1 += 2 * Math.PI; // the hand brings the handle next to the city
        await T(1500, function (k) { S.ang = S.angT = lerp(a0, a1, k); var v = lerp(90, G, k), p = knob(v); S.ringKm = v; v = Math.round(v / 5) * 5; if (v !== guess) set(v); hx = p[0]; hy = p[1]; put(); }); await press(0); await T(420);
        /* 2: GO */
        var P = $('#panel'), g = $('#go'); step(2, function () { return around('#panel'); }, 'Press GO'); await to([P.offsetLeft + g.offsetLeft + g.offsetWidth * .6, P.offsetTop + g.offsetTop + g.offsetHeight * .6], 560); await T(100); g.classList.add('down'); Snd.play('press'); await press(1); await press(0); g.classList.remove('down'); await T(160);
        step(2, area, 'The truck drives exactly that far'); H.classList.add('nohand'); panel('ask busy'); Snd.engine(true); S.move = 1; S.flag = '0 km'; Tween.run(250, function (k) { S.flagA = k; }); Tween.run(300, function (k) { S.knob = 1 - k; S.ring = 1 - k * .5; });
        await T(1500, function (k) { S.km = r.km * k; S.flag = Math.round(G * k) + ' km'; }, ease.soft); S.move = 0; Snd.engine(false); Snd.play('win'); Santa.jump(); Tween.run(420, function (k) { S.hop = Math.sin(k * Math.PI) * 20 * U; S.pinHop = k * 34 * U; }, ease.soft);
        /* 3: the boxes */
        $('#real').textContent = r.km + ' km'; $('#yours').textContent = G + ' km'; $('#acc').textContent = pct + '%'; $('#accText').textContent = '+3 boxes'; panel('answer great'); await T(520); H.classList.add('nohand'); step(3, function () { return around('#truck'); }, 'Good guess = up to 3 boxes.<br>10 boxes = <em>' + C.discount + '</em>', 1); ticket('load', r.to); var B = GeoMap.pt(r.end[0], r.end[1]);
        for (var i = 0; i < 3; i++) { flyBox([B[0], B[1] - 30 * U], r.to); await T(230); } await T(1750);
      })().then(function () { if (endShow && !over) endShow(); }, function (e) { if (e !== STOP) throw e; });
    });
  }
  /* a SPEEDIXA truck honks when somebody clicks it. The mouse alone only shakes it: in the game the mouse meets the truck all the time */
  var hornT = 0, bumpT = 0; function horn() { var n = performance.now(); if (n - hornT < 1200 || Tween.hold || mode === 'show') return false; hornT = n; Snd.play('horn'); return true; }
  function bump(T) { var n = performance.now(); if (n - bumpT < 900) return; bumpT = n; T.classList.remove('bump'); void T.offsetWidth; T.classList.add('bump'); }
  function onTruck(e) { return S.at && S.truck > .9 && Math.abs(e.clientX - S.at[0]) < 62 * U && Math.abs(e.clientY - S.at[1]) < 24 * U; }
  function toot(T) { if (!horn()) return; bump(T); var b = T.getBoundingClientRect(); Fx.word('Honk!', PHONE ? b.left + b.width * .5 : b.left - 78 * U, PHONE ? b.bottom + 120 * U : b.top + 225 * U, 42 * U, '#212429', -24); /* beside the card, never over its texts */ }
  function mapHonk() { if (!horn()) return; Fx.word('Honk!', S.at[0], S.at[1] - 40 * U, 40 * U, '#212429'); Tween.run(360, function (k) { S.hop = Math.sin(k * Math.PI) * 16 * U; }, ease.soft); }
  function paintSound() { $$('.snd').forEach(function (b) { b.innerHTML = icon(Snd.on ? 'volume-2' : 'volume-x'); b.setAttribute('aria-pressed', Snd.on); b.title = Snd.on ? 'Sound is on' : 'Sound is off'; b.classList.toggle('off', !Snd.on); }); }

  /* ---------- the whole game ---------- */
  function keep(n) { save = { tour: tour, leg: n, boxes: boxes, names: names.slice(0, boxes), accs: accs.slice() }; }
  me.begin = async function (n, from) { // from = the trips and boxes of a game that was left
    var t = ++token, i, sl; tour = ((n % TOURS.length) + TOURS.length) % TOURS.length; leg = from ? from.leg : 0; accs = from ? from.accs.slice() : []; names = from ? from.names.slice() : []; boxes = names.length; if (!from) { bonusDone = false; save = null; } pend = null; skipped = false; S.done = []; S.road = null; S.demo = null; S.hide = false; Tween.hold = false; resetTruck();
    for (i = 0; i < boxes; i++) { sl = slotAt(i); sl.innerHTML = boxHtml(i, names[i]); sl.className = 'in'; } $('#count').textContent = boxes; for (i = 0; i < leg; i++) S.done.push(legOf(tour, i));
    screen = 'game'; document.body.setAttribute('data-screen', 'game'); $('#finish').hidden = true; $('#start').classList.add('bye'); $('#game').hidden = false; $('#santa').hidden = false; $('#exit').hidden = true; $('#tripDots').innerHTML = '<i></i><i></i><i></i><i></i><i></i>'; panel('out'); Snd.place('game'); Ui.soundTip(); setTimeout(function () { if (screen === 'start') return; $('#start').hidden = true; var f = $('#film'); if (f) f.pause(); }, 700); Ui.arm();
    try {
      if (!from) { await show(t); alive(t); }
      for (; leg < 5 && boxes < 10; leg++) await trip(t); alive(t); mode = 'end'; panel('out');
      if (boxes < 10) { Santa.look('front', 4000); Santa.say('The truck is not full? Leave it to me!'); await wait(900); alive(t); Santa.spin(1); await wait(300); alive(t); while (boxes < 10) { var h = Santa.hand(); flyBox(h, pick(TOURS[tour].stops)[0]); await wait(190); alive(t); } await wait(900); }
      alive(t); await close(t); alive(t); done();
    } catch (e) { if (e !== STOP) throw e; }
  };
  /* the house, top left: back to the start card from everywhere. Nothing is lost */
  me.home = function () {
    if (screen === 'start') return; token++; if (endShow) endShow(); Tween.clear(); Tween.hold = false; Tween.rush = 1; replace = goDone = nextDone = null; drag = false; lively = 0; mode = 'idle'; $$('.fly').forEach(function (e) { e.remove(); });
    Snd.engine(false); Snd.hush(); Santa.quiet(); Fx.day(); panel('out'); if (!$('#tip').hidden) Ui.tipOff(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    ['#exit', '#share', '#finish', '#game', '#santa'].forEach(function (s) { $(s).hidden = true; }); S.road = null; S.done = []; S.demo = trucks(); S.hide = false; skipped = false; ['truck', 'ring', 'knob', 'dest', 'flagA', 'deer', 'move', 'hop', 'held', 'extra'].forEach(function (k) { S[k] = 0; });
    screen = 'start'; document.body.setAttribute('data-screen', 'start'); var s = $('#start'), f = $('#film'); s.hidden = false; s.classList.add('bye'); void s.offsetWidth; s.classList.remove('bye'); if (!CALM) { var p = f.play(); if (p && p.catch) p.catch(function () { /* the picture stays */ }); }
    label(); me.relayout(); behind(); Ui.act(); Snd.place('lobby'); Snd.play('whoosh');
  };
  function trucks() { return [0, 2, 3, 1].map(function (t, i) { return { roads: [0, 1, 2, 3, 4].map(function (l) { return legOf(t, l); }), i: i, km: 100, v: 62 + i * 9, flip: 1 }; }); }
  /* the big button of the start card says what comes next */
  function label() {
    var b = $('#play span'), h = $('#hint'), p = Ui.player(), go = save && (save.leg || save.boxes); b.textContent = pend && !p ? 'GET MY CODE' : go ? 'KEEP DRIVING' : p ? 'DRIVE AGAIN' : 'START THE ENGINE';
    if (pend && !p) h.innerHTML = 'Your truck<br><b>is full!</b>'; else if (go) h.innerHTML = save.leg > 4 || save.boxes > 9 ? '<b>' + save.boxes + '/10</b> boxes' : 'Trip ' + (save.leg + 1) + ' of 5<br><b>' + save.boxes + '/10</b> boxes'; else if (p) { h.innerHTML = 'Your code:<br><b></b>'; $('b', h).textContent = p.code; } else h.innerHTML = 'About<br>1 minute';
  }
  function play() {
    if (pend && !Ui.player()) { Intro.open(true); var o = pend; screen = 'finish'; $('#start').classList.add('bye'); setTimeout(function () { if (screen !== 'start') { $('#start').hidden = true; $('#film').pause(); } }, 700); Snd.place('game'); Ui.finish(o); return; }
    Intro.start(function () { if (save && (save.leg || save.boxes)) me.begin(save.tour, save); else me.begin(store.get('tour', 0)); });
  }
  async function close(t) {
    Santa.look('front', 5000); Santa.jump(); Santa.say('Full! Close the doors!'); await wait(260); alive(t); $('#truck').classList.add('full'); Snd.play('door'); Snd.play('fan'); Tween.run(300, function (k) { S.dest = Math.min(S.dest, 1 - k); }); await wait(800); alive(t); Snd.play('horn'); var b = $('#truck').getBoundingClientRect(); Fx.confetti(b.left + b.width / 2, b.top + b.height * .6, 90); Fx.show(6, [VW * .2, VH * .1, VW * .8, VH * .5]); await wait(1500);
  }
  function avg() { return accs.length ? Math.round(accs.reduce(function (a, b) { return a + b; }, 0) / accs.length) : 0; }
  function rank(a) { return a >= 95 ? 'Human GPS' : a >= 88 ? 'Long-distance pro' : a >= 78 ? 'Good co-driver' : a >= 60 ? 'Sunday driver' : 'Santa’s favourite passenger'; }
  function done() {
    var a = avg(), b = Math.max(store.get('best', 0), a), had = Ui.player(); store.set('best', b); store.set('tour', tour + 1); screen = 'finish'; Santa.quiet(); $('#santa').hidden = true;
    var vs = beat ? (a > beat ? ' You are better than your colleague (' + beat + '%)!' : a === beat ? ' The same as your colleague!' : ' Your colleague is still ahead with ' + beat + '%.') : '';
    save = null; pend = { avg: a, title: had ? 'FULL AGAIN!' : 'YOUR TRUCK\nIS FULL!', text: rank(a) + ': ' + a + '% on average.' + vs + (had ? '' : ' Tell me your name and email, and the code is yours.') }; Ui.finish(pend);
  }
  me.quick = function () { // code without playing
    if (endShow) endShow(); Intro.open(true); var back = screen; skipped = true; screen = 'finish'; S.hide = true; if (back === 'start') { $('#start').hidden = true; } $('#santa').hidden = true; me.backTo = back; Ui.finish({ title: 'NO TIME?\nNO PROBLEM.', text: 'Tell me your name and email, and the code is yours.', close: true });
  };
  me.stay = function () { if (screen === 'start') $('#play').click(); else if (screen === 'finish' && !PHONE) $('#fname').focus(); };
  me.bonus = function () { if (bonusDone || screen !== 'game' || boxes >= 9 || (mode !== 'guess' && mode !== 'result')) return false; bonusDone = true; Santa.jump(); Santa.say('One more box! That is your bonus for ten clicks.'); Snd.play('win'); flyBox(Santa.hand(), S.road.to); return true; };
  me.info = function () { return { screen: screen, boxes: boxes, avg: avg(), tour: tour + 1, trips: accs.length, skipped: skipped, mode: mode, leg: leg, saved: save, real: S.road ? S.road.km : 0, air: S.road ? S.road.air : 0, guess: guess }; };
  me.party = function (ms) { lively = performance.now() + ms; };
  me.best = function () { return store.get('best', 0); };

  me.init = function (legs) {
    legs.legs.forEach(function (l) { LEG[l[0] + '>' + l[1]] = l; }); paintSound(); S.demo = trucks();
    beat = clamp(parseInt((/[?&]beat=(\d+)/.exec(location.search) || [])[1], 10) || 0, 0, 100); label(); if (beat) $('#lead').innerHTML = 'Your colleague has <b>' + beat + '%</b>. Can you do better? A full truck gives you <b>5% off</b> your next transport.';
    $('#play').addEventListener('click', play); $$('#home,.home2').forEach(function (b) { b.addEventListener('click', me.home); }); $('#again').addEventListener('click', function () { $('#finish').hidden = true; $('#santa').hidden = false; me.begin(store.get('tour', 0)); });
    $('#fclose').addEventListener('click', function () { $('#finish').hidden = true; skipped = false; S.hide = false; screen = me.backTo || 'start'; document.body.setAttribute('data-screen', screen); if (screen === 'start') { $('#start').hidden = false; $('#start').classList.remove('bye'); } else $('#santa').hidden = false; });
    $('#ask').addEventListener('submit', function (e) { e.preventDefault(); }); $('#go').addEventListener('click', function (e) { e.preventDefault(); if (mode !== 'guess' || !goDone) return; if (!touched) { Santa.no(); Santa.say('First set the kilometres. Then GO!'); $('#panel').classList.remove('shake'); void $('#panel').offsetWidth; $('#panel').classList.add('shake'); tipAt = performance.now(); return; } if (guess < 10) return; var f = goDone; goDone = null; f(guess); });
    $('#range').addEventListener('input', function () { setGuess(+this.value, 'range'); });
    $('#km').addEventListener('input', function () { this.value = this.value.replace(/\D/g, ''); if (this.value) setGuess(+this.value, 'type'); }); $('#km').addEventListener('focus', function () { this.select(); });
    $('#km').addEventListener('keydown', function (e) { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setGuess(guess + (e.key === 'ArrowUp' ? 10 : -10)); } });
    $$('.step').forEach(function (b) { var h; function go() { setGuess(guess + +b.getAttribute('data-d')); } b.addEventListener('pointerdown', function (e) { e.preventDefault(); go(); clearInterval(h); h = setTimeout(function () { h = setInterval(go, 70); }, 380); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { b.addEventListener(n, function () { clearInterval(h); clearTimeout(h); }); }); b.addEventListener('click', function (e) { if (!e.detail) go(); }); });
    $('#next').addEventListener('click', function () { if (nextDone) nextDone(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && nextDone && screen === 'game' && $('#exit').hidden && document.activeElement !== $('#next')) nextDone(); });
    $$('.snd').forEach(function (b) { b.addEventListener('click', function () { Snd.toggle(); paintSound(); if (screen === 'game') Ui.tipOff(); }); });
    $('#how').addEventListener('click', function (e) { var b = $('#sound').getBoundingClientRect(); if (e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom) $('#sound').click(); else if (endShow) endShow(); });
    document.addEventListener('keydown', function (e) { if (endShow && !e.repeat && $('#exit').hidden && $('#share').hidden && /^(Enter|Escape| )$/.test(e.key)) { e.preventDefault(); endShow(); } });
    /* pull the ring on the map */
    var L = $('#live'); function pull(e) { var w = GeoMap.inv(e.clientX, e.clientY), dx = w[0] - S.road.start[0], dy = w[1] - S.road.start[1], d = Math.hypot(dx, dy); S.ang = S.angT = Math.atan2(dy, dx); S.held = 1; setGuess(Math.max(20, Math.round(d * ROADS / 5) * 5)); }
    L.addEventListener('pointerdown', function (e) { if (mode === 'guess') { drag = true; try { L.setPointerCapture(e.pointerId); } catch (x) { /* old browser */ } pull(e); } else if (onTruck(e)) mapHonk(); else Tween.rush = 3.2; }); L.addEventListener('pointermove', function (e) { if (drag && mode === 'guess') pull(e); else L.style.cursor = mode === 'guess' ? 'grab' : onTruck(e) ? 'pointer' : ''; });
    $('#truck .lorry').addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') bump($('#truck')); }); $('#truck .lorry').addEventListener('click', function () { toot($('#truck')); });
    ['pointerup', 'pointercancel'].forEach(function (n) { window.addEventListener(n, function () { drag = false; S.held = 0; Tween.rush = 1; }); });
    Clock.on(function (t, dt) { if (mode === 'guess') { S.ringKm += (guess - S.ringKm) * Math.min(1, dt * (drag ? 30 : 11)); } else if (mode === 'drive') S.ringKm += (guess - S.ringKm) * Math.min(1, dt * 11); var now = performance.now(); tips(now); if (S.move) lively = Math.max(lively, now + 1500); Snd.mood(Cinema.isOpen() ? 'film' : Tween.hold ? 'soft' : now < lively ? 'drive' : screen === 'game' ? 'calm' : 'form'); });
  };
  return me;
})();
window.Game = Game;

/* The start card: it arrives as a gift; Santa behind the trailer, the truck that honks, the reindeer behind the card, the start of the engine */
var Intro = (function () {
  var me = {}, awake = false, honkT = 0, helloT = 0, helloN = 0, nextUp = 1e9, over = false, wrapped = true, calmTill = 0, scene, boot = null;
  var here = function () { return document.body.getAttribute('data-screen') === 'start' && !boot && !wrapped; };
  /* browsers let a page make a sound only after the first click or key */
  function loud() { return Snd.on && (awake || !!(navigator.userActivation && navigator.userActivation.hasBeenActive)); }
  function restart(e, c) { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); }

  /* ---------- the truck ---------- */
  me.honk = function (force) {
    var now = performance.now(); if (now - honkT < (force ? 1200 : 6000)) return; honkT = now; restart(scene, 'honk'); clearTimeout(me.ht); me.ht = setTimeout(function () { scene.classList.remove('honk'); }, 1150);
    if (loud()) Snd.play('horn'); var b = scene.getBoundingClientRect(); $('#hello').classList.remove('on'); Fx.word('Honk!', b.left + b.width * .49, b.top + b.height * .8, 50 * U, '#E3000F', -20); setTimeout(function () { if (here()) Fx.word('Honk!', b.left + b.width * (PHONE ? .6 : .8), b.top + b.height * .47, 62 * U, '#E3000F', 26); }, 360);
  };
  /* ---------- the gift. No browser plays a sound before the first click, so the first click is a nice one: it opens the paper and starts the music ---------- */
  me.wrapped = function () { return wrapped; };
  me.open = function (quiet) {
    if (!wrapped) return; wrapped = false; calmTill = performance.now() + 1900; var g = $('#gift'), b = g.getBoundingClientRect(); document.body.classList.remove('wrapped'); Snd.place('lobby'); behind(); D.next = me.now + 6.5;
    if (quiet) { g.remove(); nextUp = me.now + 4; return; }
    Snd.play('whoosh'); Snd.play('bells'); g.classList.add('open'); g.tabIndex = -1; Fx.confetti(b.left + b.width / 2, b.top + b.height * .42, 120); Fx.dust(b.left + b.width / 2, b.top + b.height * .42, 40, '#FFD56B');
    setTimeout(function () { g.remove(); }, CALM ? 80 : 1350); setTimeout(function () { if (here()) me.hello(true); }, CALM ? 200 : 1150);
  };
  /* ---------- Santa behind the trailer: he pops up, waves and hides again ---------- */
  function up(ms) { scene.classList.add('up'); clearTimeout(me.st); me.st = setTimeout(down, ms); }
  function down() { $('#hello').classList.remove('on'); behind(); scene.classList.remove('talks'); if (over && here()) { me.st = setTimeout(down, 400); return; } scene.classList.remove('up'); nextUp = me.now + rnd(6, 10); }
  me.hello = function (force) {
    var now = performance.now(); if (now - helloT < (force ? 700 : 2600)) { if (over) up(900); return; } helloT = now; var t = ['Ho ho ho! Get in!', XMAS ? 'Merry Christmas! Shall we go?' : 'Happy New Year! Shall we go?', 'Hold on tight! I drive fast.', 'Here we go! Press the button!'][helloN++ % 4], h = $('#hello'); h.textContent = t; restart(h, 'on'); scene.classList.add('talks'); if (loud()) Snd.speak(t); up(3200); setTimeout(behind, 330);
    var b = scene.getBoundingClientRect(); Fx.boom(b.left + b.width * (PHONE ? .7 : .9), b.top + b.height * .1, .6, ['#FFD56B', '#fff', '#FF4B55']); if (loud()) Snd.play('boom');
  };
  /* ---------- the reindeer looks out from another side every time ---------- */
  var D = { el: null, a: 0, v: 0, t: 0, next: 2.2, side: '', n: 0, out: 0 }, SIDES = ['right', 'left', 'top', 'bottom'];
  function sideOf() { // only where there is room
    var c = $('#start .card').getBoundingClientRect(), L = SIDES.filter(function (s) { return s !== D.side && (s === 'right' ? VW - c.right > 90 * U : s === 'left' ? c.left > 90 * U : s === 'top' ? c.top > 74 * U : VH - c.bottom > 70 * U); }); if (!D.n && L.indexOf('right') >= 0) return 'right'; return L.length ? pick(L) : '';
  }
  function show() { var s = sideOf(); if (!s) { D.next += 5; return; } D.side = s; D.n++; D.el.setAttribute('data-side', s); D.x = rnd(.12, .6); D.t = 1; }
  me.scare = function () {
    if (D.t < .5) return; D.t = 0; D.v = 2.2; D.fast = 1; var b = D.el.getBoundingClientRect(), x = clamp(b.left + b.width * .8, 30, VW - 30), y = clamp(b.top + b.height * .4, 30, VH - 30); if (loud()) Snd.play('deer'); Fx.dust(x, y, 22); Fx.word(pick(['Hmpf!', 'Pfff!', 'Oh!']), D.side === 'left' ? x - b.width * .5 : x - 30 * U, y - 60 * U, 40 * U, '#212429', D.side === 'left' ? -30 : 30); D.next = me.now + rnd(1.3, 2.4);
  };
  function deer(t, dt) {
    if (PHONE || CALM && D.n) { D.el.style.opacity = PHONE ? 0 : 1; if (PHONE) return; }
    if (t > D.next) { if (D.t) { D.t = 0; D.next = t + rnd(1.4, 3); } else { show(); D.next = t + rnd(5, 7.5); } }
    D.v += ((D.t - D.a) * (D.fast ? 260 : 62) - D.v * (D.fast ? 26 : 11)) * dt; D.a += D.v * dt; if (!D.t && D.a < .01 && Math.abs(D.v) < .05) { D.a = D.v = D.fast = 0; D.el.style.visibility = 'hidden'; return; }
    D.el.style.visibility = 'visible'; var c = $('#start .card').getBoundingClientRect(), w = (D.side === 'top' || D.side === 'bottom' ? 26 : 35) * 10 * U, h = w * 553 / 560, x, y, r = Math.sin(t * 1.9) * 1.1, m = 1, k = D.a;
    if (D.side === 'right') { x = c.right - w + w * .62 * k; y = c.bottom - h - (document.body.classList.contains('tight') ? 26 : 96) * U; }
    else if (D.side === 'left') { x = c.left - w * .62 * k; y = c.bottom - h - 26 * U; m = -1; }
    else if (D.side === 'top') { x = c.left + c.width * D.x; y = c.top + 12 * U - Math.min(c.top + 34 * U, h * .57) * k; }
    else { x = VW * (D.x < .36 ? .02 : .3 + D.x * .3); y = VH + 10 * U - Math.min(VH - c.bottom + 50 * U, h * .6) * k; m = D.x < .36 ? 1 : -1; }
    D.el.style.width = w + 'px'; D.el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scaleX(' + m + ') rotate(' + r.toFixed(2) + 'deg)';
  }

  /* ---------- START THE ENGINE: red card, speedometer, logo. The times belong to audio/boot.py ---------- */
  var PIV = [499, 98], FIRST = 1.62, STEP = .07, HIT = 2.24, END = 3.45;
  function curve(t, p) { for (var i = 1; i < p.length; i++) if (t < p[i][0]) { var k = clamp((t - p[i - 1][0]) / (p[i][0] - p[i - 1][0]), 0, 1); return lerp(p[i - 1][1], p[i][1], k); } return p[p.length - 1][1]; }
  function rpm(t) { return curve(t, [[.76, 0], [.86, 330], [.96, 520], [1.18, 1750], [1.31, 1880], [1.54, 900], [1.72, 0]]) / 1880; }
  me.paint = function (t) { // one picture of the start, t = seconds since the click
    var B = boot, e = B.el, k = ease.soft(clamp(t / .46, 0, 1)), R = B.far * k; e.style.clipPath = e.style.webkitClipPath = t > .5 ? 'none' : 'circle(' + R.toFixed(1) + 'px at ' + B.x + 'px ' + B.y + 'px)'; B.ring.style.transform = 'translate(' + (B.x - R) + 'px,' + (B.y - R) + 'px)'; B.ring.style.width = B.ring.style.height = 2 * R + 'px'; B.ring.style.opacity = t < .5 ? 1 : 0;
    var crank = t > .1 && t < .8 ? Math.pow(.5 + .5 * Math.sin(2 * Math.PI * 6.6 * (t - .1)), 1.5) : 0, v = rpm(t), sh = crank * 2.4 + v * v * 7 * (t < 1.5 ? 1 : 0) + (t > HIT ? 16 * Math.exp(-(t - HIT) / .09) : 0);
    B.shake.style.transform = 'translate(' + (Math.sin(t * 91) * sh * U * .5).toFixed(2) + 'px,' + (Math.cos(t * 77) * sh * U * .5).toFixed(2) + 'px)';
    /* camera: first close to the dial, then the whole logo */
    var c = ease.io(clamp((t - 1.3) / .42, 0, 1)), a = ease.out(clamp((t - .16) / .4, 0, 1)), z = lerp(2.05 + .16 * v, 1, c) * lerp(.82, 1, a) * (t > HIT ? 1 + .07 * Math.exp(-(t - HIT) / .1) : 1), cx = lerp(468, 300, c), cy = lerp(74, 82, c); B.cam.setAttribute('transform', 'translate(300 82) scale(' + z.toFixed(4) + ') translate(' + -cx.toFixed(2) + ' ' + -cy.toFixed(2) + ')'); B.svg.style.opacity = a;
    /* needle: it trembles with the starter, jumps over the limit and comes back to its place in the logo */
    var n = t < .76 ? -112 + crank * 9 : t < 1.72 ? lerp(-112, 34, Math.pow(v, .8)) + Math.sin(t * 120) * 3 * v : 0; if (t >= 1.31 && t < 1.8) n = lerp(34, 0, ease.back(clamp((t - 1.31) / .42, 0, 1))); B.needle.setAttribute('transform', 'rotate(' + n.toFixed(2) + ' ' + PIV[0] + ' ' + PIV[1] + ')');
    var o = 1 - clamp((t - 1.3) / .22, 0, 1); B.marks.style.opacity = o; B.num.style.opacity = o * a; B.num.textContent = Math.round(Math.pow(v, .85) * 90); B.tip.style.opacity = t < .76 ? .35 : 1; B.arcOn.style.strokeDashoffset = 100 - clamp((n + 112) / 112, 0, 1) * 100; B.arcOn.style.opacity = o;
    /* letters drive in, the last one brings the horn */
    B.parts.forEach(function (p, i) { var q = clamp((t - FIRST - i * STEP * 7 / 6 + .2) / .26, 0, 1), s = ease.back(q); p.style.opacity = q ? Math.min(1, q * 3) : 0; p.setAttribute('transform', 'translate(' + ((s - 1) * 330).toFixed(1) + ' 0) skewX(' + ((1 - q) * -24).toFixed(1) + ')'); });
    var g = clamp((t - HIT) / .3, 0, 1); B.tag.style.opacity = g ? 1 : 0; B.tag.setAttribute('transform', 'translate(' + ((1 - ease.back(g)) * 90).toFixed(1) + ' 0)'); B.shine.setAttribute('x', lerp(-160, 720, clamp((t - HIT - .22) / .7, 0, 1)));
    B.flash.style.opacity = t > HIT ? .75 * Math.exp(-(t - HIT) / .12) : 0; B.wave.style.opacity = t > HIT ? clamp(1 - (t - HIT) / .6, 0, 1) : 0; B.wave.style.transform = 'translate(-50%,-50%) scale(' + (t > HIT ? .3 + 2.4 * ease.out(clamp((t - HIT) / .6, 0, 1)) : 0) + ')';
    /* wind lines */
    var x = B.c, w = B.w, h = B.h, sp = t < .76 ? .12 : t < 1.72 ? .25 + v * 2.6 : 1.2 * Math.exp(-(t - 1.72) / .6) + .22; B.off += sp * (t - B.last) * 1.5; B.last = t; x.clearRect(0, 0, w, h); x.lineCap = 'round';
    for (var i = 0; i < 34; i++) { var f = i * .618034 % 1, l = i * .754878 % 1, d = .5 + (i * .37 % 1), px = 1.2 - (l + B.off * d) % 1.4, ln = (.03 + sp * .16) * d; x.globalAlpha = .1 + .2 * d * Math.min(1, sp); x.strokeStyle = i % 3 ? '#fff' : '#7d000c'; x.lineWidth = (1.5 + 3 * d) * U; x.beginPath(); x.moveTo(px * w, f * h); x.lineTo((px + ln) * w, f * h); x.stroke(); }
  };
  me.start = function (then) { // then() starts the game
    if (boot) return; me.open(true); var card = $('#start .card'), e = $('#boot'), b = card.getBoundingClientRect(), p = $('#play').getBoundingClientRect(), s = $('svg', e), cv = $('canvas', e); if (CALM) { then(); return; }
    boot = { el: e, svg: s, cam: $('.cam', e), needle: $('.needle', e), marks: $('.marks', e), num: $('.kmn', e), tip: $('.tip', e), arcOn: $('.arcon', e), parts: $$('.l', e), tag: $('.tag', e), shine: $('.shine rect', e), flash: $('.flash', e), wave: $('.wave', e), shake: $('.quake', e), ring: $('.ring', e), c: cv.getContext('2d'), w: b.width, h: b.height, off: 0, last: 0, x: p.left - b.left + p.width / 2, y: p.top - b.top + p.height / 2 };
    boot.far = Math.hypot(Math.max(boot.x, b.width - boot.x), Math.max(boot.y, b.height - boot.y)) + 20; var q = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(b.width * q); cv.height = Math.round(b.height * q); boot.c.setTransform(q, 0, 0, q, 0, 0);
    e.hidden = false; $('#hello').classList.remove('on'); scene.classList.remove('up', 'talks', 'honk'); D.t = 0; Snd.hush(); Snd.place(''); Snd.boot(); var t0 = performance.now(), over = false, hit = false;
    var end = function () { if (over) return; over = true; e.removeEventListener('click', skip); document.removeEventListener('keydown', key); then(); setTimeout(function () { e.hidden = true; boot = null; }, 720); };
    var skip = function () { if (performance.now() - t0 > 350) { Snd.bootEnd(); end(); } }, key = function (v) { if (/^(Enter|Escape| )$/.test(v.key) && !v.repeat) { v.preventDefault(); skip(); } }; e.addEventListener('click', skip); document.addEventListener('keydown', key);
    (function f() { if (!boot) return; var t = (performance.now() - t0) / 1000; me.paint(t); if (!hit && t > HIT) { hit = true; Fx.dust(b.left + b.width * .5, b.top + b.height * .5, 46); Fx.confetti(b.left + b.width * .5, b.top + b.height * .52, 40); } if (t > END) end(); if (t < END + .8) requestAnimationFrame(f); })();
  };
  me.busy = function () { return !!boot; };

  me.init = function () {
    scene = $('#scene'); D.el = $('#deer');
    /* a finger counts only when it is lifted, a mouse button at once */
    ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(function (n) { document.addEventListener(n, function () { if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; awake = true; if (!Snd.awake()) Snd.wake(); }, true); });
    if (window.EARLY) setTimeout(function () { awake = true; Snd.wake(); me.open(); }, 150); // the gift was clicked while the page was still loading
    document.addEventListener('click', function (e) { if (wrapped && $('#exit').hidden && $('#share').hidden && !e.target.closest('.snd,#exit,#share') && document.body.getAttribute('data-screen') === 'start') me.open(); });
    document.addEventListener('keydown', function (e) { if (wrapped && !e.repeat && $('#exit').hidden && /^(Enter| )$/.test(e.key) && !e.target.closest('button,a,input')) { e.preventDefault(); me.open(); } });
    var T = $('#hitTruck'), H = $('#hitSanta'); [[T, me.honk], [H, me.hello], [D.el, me.scare]].forEach(function (p) { p[0].addEventListener('pointerenter', function (e) { if (e.pointerType === 'touch' || !here()) return; over = p[0] === H; if (performance.now() > calmTill) p[1](); }); p[0].addEventListener('click', function () { if (here()) p[1](true); }); });
    H.addEventListener('pointerleave', function () { over = false; helloT = Math.min(helloT, performance.now() - 1200); });
    Clock.on(function (t, dt) {
      me.now = t; if (!here() || document.hidden) return; if (t - (me.seen || t) > 3) { D.next = t + 2.5; nextUp = t + 1.2; } me.seen = t; for (var i = 0, n = Math.max(1, Math.ceil(dt / .012)); i < n; i++) deer(t, dt / n);
      if (t > nextUp && !scene.classList.contains('up')) up(2500);
    });
  };
  return me;
})();
window.Intro = Intro;

/* start */
function layout() {
  VW = window.innerWidth; VH = window.innerHeight; PHONE = VW < 760 || (VH > VW * 1.12 && VW < 1100);
  U = PHONE ? clamp(Math.min(VW / 390, VH / 760), .82, 1.7) : clamp(Math.min(VW / 1600, VH / 900), VH < 520 ? .56 : .72, 1.7);
  document.documentElement.style.setProperty('--u', U); document.body.classList.toggle('phone', PHONE); document.body.classList.toggle('low', !PHONE && VH < 520); Ui.labels(); Game.relayout(); behind();
}
/* where the snow must not cover the text: left, top, start of the picture, bottom, right, start of the text on a phone */
function behind() { var f = $('#finish'), b = $(f.hidden ? '#start .card' : '#finish .card').getBoundingClientRect(), t = $('.text h1').getBoundingClientRect(); Fx.behind = b.width ? [b.left, b.top, b.left + b.width * .3, b.bottom, b.right, t.top] : null; Fx.free = f.hidden ? ['#start .qr', '#hello.on'].map(function (s) { var e = $(s); return e && e.getBoundingClientRect(); }).filter(Boolean) : null; }
(function () {
  GeoMap.load(DATA); Scene.load(); Fx.load(); Ui.init(); Cinema.init(); Game.init(DATA.legs); Santa.init(); Intro.init(); layout();
  var film = $('#film'), data = false, roll = function () { if (CALM) return; var p = film.play(); if (p && p.catch) p.catch(function () { /* the picture stays */ }); };
  /* some windows allow no blob addresses, some no videos at all: then our own player draws the clip */
  film.addEventListener('error', function () { if (!data) { data = true; film.src = 'data:video/mp4;base64,' + FILM; roll(); return; } if (!FILM || CALM) return; var c = Reel(bytes(FILM), REEL.start, true); FILM = ''; c.addEventListener('loadeddata', function () { c.id = 'film'; film.parentNode.replaceChild(c, film); film = c; }, { once: true }); c.play().catch(function () { /* the picture stays */ }); });
  film.addEventListener('loadeddata', function () { FILM = ''; }, { once: true });
  film.src = ASSET('start.mp4'); roll();
  var T; window.addEventListener('resize', function () { clearTimeout(T); T = setTimeout(layout, 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(); document.body.classList.add('ready'); }); else document.body.classList.add('ready');
  Clock.on(function (t, dt) { GeoMap.draw(); Scene.draw(t, dt); Fx.draw(t, dt); });
  /* fireworks over the start card */
  var next = 1.2; Clock.on(function (t) {
    if (document.body.getAttribute('data-screen') !== 'start' || document.hidden || Intro.busy() || Intro.wrapped()) return; if (!next || t > next + 60) next = t + .8;
    if (t > next) { next = t + rnd(1.8, 3.6); var b = $('#start .card').getBoundingClientRect(); Fx.boom(rnd(b.left + b.width * .58, b.right - 40), b.top + rnd(-50, 60) * U, rnd(.5, .9), pick([['#E3000F', '#FF4B55', '#A80010'], ['#E9A23B', '#FFD56B', '#E3000F'], ['#E3000F', '#fff', '#FFD56B']])); }
  });
  /* the card moves a little with the mouse */
  if (!CALM) window.addEventListener('pointermove', function (e) { if (PHONE || document.body.getAttribute('data-screen') !== 'start') return; var c = $('#start .card'); c.style.setProperty('--mx', ((e.clientX / VW - .5) * 2).toFixed(3)); c.style.setProperty('--my', ((e.clientY / VH - .5) * 2).toFixed(3)); }, { passive: true });
  Clock.start();
})();
