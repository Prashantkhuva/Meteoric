import 'package:flutter_test/flutter_test.dart';
import 'package:meteoric_admin/core/maps_link.dart';

void main() {
  test('no link: note unchanged', () {
    expect(splitMapsLink('Call after 5 pm').url, isNull);
    expect(splitMapsLink('Call after 5 pm').rest, 'Call after 5 pm');
    expect(splitMapsLink(null).rest, '');
  });

  test('pulls out each kind of Google Maps link', () {
    for (final u in [
      'https://www.google.com/maps/place/Zeel+Metal/@22.3,70.8,17z/data=!4m6',
      'https://google.com/maps?cid=3436911281989927929',
      'https://maps.google.com/?cid=3436911281989927929',
      'https://www.google.co.in/maps/search/zeel+metal',
      'https://maps.app.goo.gl/AbC123xyz',
      'https://goo.gl/maps/AbC123xyz',
    ]) {
      expect(splitMapsLink('Seen online $u ok').url, u);
    }
  });

  test('drops the label and the link, keeps the rest of the note', () {
    final r = splitMapsLink(
      'Good fit, no site.\nGoogle Maps: https://maps.app.goo.gl/AbC123\nRating 4.6',
    );
    expect(r.url, 'https://maps.app.goo.gl/AbC123');
    expect(r.rest, 'Good fit, no site.\nRating 4.6');
  });

  test('a note that is only the link leaves an empty note', () {
    final r = splitMapsLink('Maps link - https://maps.app.goo.gl/AbC123');
    expect(r.url, 'https://maps.app.goo.gl/AbC123');
    expect(r.rest, '');
  });

  test('trailing punctuation is not part of the link; other URLs stay', () {
    expect(
      splitMapsLink('see https://maps.app.goo.gl/AbC123.').url,
      'https://maps.app.goo.gl/AbC123',
    );
    expect(splitMapsLink('Site: https://zeelmetal.com/about').url, isNull);
  });
}
