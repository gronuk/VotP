/// One vote per user per video. Score is whole stars: 0-5.
Class VotP.Rating Extends %Persistent
{

Property UserId As %String(COLLATION = "EXACT", MAXLEN = 64) [ Required ];

/// YouTube IDs are case sensitive, so collation must be EXACT
Property VideoId As %String(COLLATION = "EXACT", MAXLEN = 11) [ Required ];

Property Score As %Integer(MAXVAL = 5, MINVAL = 0) [ Required ];

Property UpdatedAt As %TimeStamp [ Required ];

Index UserVideo On (UserId, VideoId) [ Unique ];

}
